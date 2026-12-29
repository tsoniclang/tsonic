import type { Specialization } from "./occurrences.js";
import type { borrow } from "../platform/core.js";
import type { BodyRows } from "../core/bodies/body.js";
import { type Child, type Pause, StatementRow } from "../core/bodies/links.js";
import {
    Arm,
    Branch,
    BreakLoop,
    Choose,
    CloseBody,
    ContinueLoop,
    Cursor,
    Declare,
    Destructure,
    Elements,
    Evaluate,
    Handler,
    Loop,
    Offer,
    Part,
    Producer,
    Protected,
    type Protocol,
    ReturnValue,
    Scalars,
    Sequence,
    Split,
    type StatementKind,
    Store,
    ThrowValue,
    Traversal,
    Update,
} from "../core/bodies/statements.js";
import { type Point, type BindingRef, ExpressionRef, StatementRef } from "../core/bodies/structure.js";
import { Error, is, move, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Occurrences } from "./occurrences.js";
import { Renumbering } from "./renumber.js";

function optional(ids: Occurrences, value: Child | null): Child | null {
    return value === null ? null : ids.child(value);
}

function binding(ids: Occurrences, value: BindingRef | null): BindingRef | null {
    return value === null ? null : ids.binding(value);
}

function selected(ids: Occurrences, value: StatementRef | null): StatementRef | null {
    if (value === null) {
        return null;
    }
    const change: borrow<Specialization | Renumbering> = ids.change;
    if (is<Renumbering>(change)) {
        const next = change.retained().forward(value);
        if (!is<StatementRef>(next) || !change.retained().statement(next)) {
            return null;
        }
    }
    return ids.statement(value);
}

function decision(ids: Occurrences, value: Child): boolean | null {
    const change: borrow<Specialization | Renumbering> = ids.change;
    const point = value.decision;
    return point !== null && is<Renumbering>(change) ? change.retained().choice(point) : null;
}

function sequence(ids: Occurrences, value: Sequence): Sequence {
    let children = createList<StatementRef>();
    for (let i: uint32 = 0; i < rowCount(value.children); i += 1) {
        let next: StatementRef | null = rowAt(value.children, i);
        let left = rowCount(ids.source.statements);
        while (next !== null) {
            if (left === 0) {
                throw new Error("Circular branch replacement");
            }
            left -= 1;
            const mapped = selected(ids, next);
            if (mapped === null) {
                break;
            }
            appendRow(children, mapped);
            const change: borrow<Specialization | Renumbering> = ids.change;
            const survivor = is<Renumbering>(change) ? change.retained().forward(next) : next;
            if (!is<StatementRef>(survivor)) {
                throw new Error("A folded statement must name another statement");
            }
            const op: borrow<StatementKind<Child, Pause, Point>> = rowAt(ids.source.statements, survivor.position).kind;
            if (!is<Branch<Child>>(op)) {
                break;
            }
            const result = decision(ids, op.test);
            // An effectful folded test occupies the original statement position.
            // Follow it with just its selected arm.
            next = result === null ? null : result ? op.yes : op.no;
        }
    }
    return new Sequence(ids.scope(value.scope), move(children), ids.point(value.enter), ids.point(value.fallthrough));
}

function pattern(ids: Occurrences, value: Destructure<Child>): Destructure<Child> {
    let parts = createList<Part<Child>>();
    for (let i: uint32 = 0; i < rowCount(value.parts); i += 1) {
        const item = rowAt(value.parts, i);
        appendRow(
            parts,
            new Part<Child>(
                item.field,
                optional(ids, item.selector),
                binding(ids, item.binding),
                item.rest,
                ids.point(item.acquire),
            ),
        );
    }
    return new Destructure<Child>(ids.child(value.source), move(parts), ids.point(value.complete));
}

function statement(ids: Occurrences, id: StatementRef): StatementKind<Child, Pause, Point> {
    const value: borrow<StatementKind<Child, Pause, Point>> = rowAt(ids.source.statements, id.position).kind;
    if (is<Sequence>(value)) {
        return sequence(ids, value);
    }
    if (is<Evaluate<Child>>(value)) {
        return new Evaluate<Child>(ids.child(value.value));
    }
    if (is<Declare<Child>>(value)) {
        return new Declare<Child>(ids.binding(value.binding), optional(ids, value.initial), ids.point(value.complete));
    }
    if (is<Destructure<Child>>(value)) {
        return pattern(ids, value);
    }
    if (is<Store<Child>>(value)) {
        return new Store<Child>(
            ids.child(value.place),
            ids.child(value.value),
            ids.point(value.replace),
            ids.point(value.install),
        );
    }
    if (is<Update<Child>>(value)) {
        return new Update<Child>(
            ids.child(value.place),
            ids.point(value.old),
            ids.child(value.right),
            value.operation,
            ids.point(value.compute),
            ids.point(value.replace),
            ids.point(value.install),
        );
    }
    if (is<Split<Child>>(value)) {
        return new Split<Child>(
            ids.child(value.source),
            ids.child(value.at),
            ids.binding(value.left),
            ids.binding(value.right),
            value.mode,
            ids.point(value.begin),
            ids.point(value.end),
        );
    }
    if (is<Branch<Child>>(value)) {
        if (decision(ids, value.test) !== null) {
            return new Evaluate<Child>(ids.child(value.test));
        }
        return new Branch<Child>(ids.child(value.test), ids.statement(value.yes), selected(ids, value.no));
    }
    if (is<Choose<Child>>(value)) {
        return choice(ids, value);
    }
    if (is<Loop<Child>>(value)) {
        return new Loop<Child>(
            selected(ids, value.initial),
            optional(ids, value.test),
            value.testAfterBody,
            ids.statement(value.body),
            selected(ids, value.step),
            ids.point(value.onContinue),
            ids.point(value.onBreak),
        );
    }
    if (is<Traversal<Child, Pause, Point>>(value)) {
        return traversal(ids, value);
    }
    if (is<Protected>(value)) {
        const handler = value.handler;
        const change: borrow<Specialization | Renumbering> = ids.change;
        const silent = is<Renumbering>(change) && !change.retained().handler(id);
        const caught =
            handler === null || silent ? null : new Handler(binding(ids, handler.error), ids.statement(handler.body));
        return new Protected(ids.statement(value.body), caught, selected(ids, value.finalizer), ids.point(value.after));
    }
    if (is<ReturnValue<Child>>(value)) {
        return new ReturnValue<Child>(optional(ids, value.value));
    }
    if (is<ThrowValue<Child>>(value)) {
        return new ThrowValue<Child>(ids.child(value.error));
    }
    if (is<BreakLoop>(value)) {
        return new BreakLoop(ids.statement(value.loop));
    }
    if (is<ContinueLoop>(value)) {
        return new ContinueLoop(ids.statement(value.loop));
    }
    if (is<CloseBody>(value)) {
        return new CloseBody();
    }
    return new Offer<Child, Pause>(
        ids.child(value.value),
        value.delegated,
        ids.point(value.transfer),
        ids.pause(value.waiting),
    );
}

function survives(ids: Occurrences, child: Child): boolean {
    const change: borrow<Specialization | Renumbering> = ids.change;
    if (!is<Renumbering>(change)) {
        return true;
    }
    const next = change.retained().forward(child.expression);
    return is<ExpressionRef>(next) && change.retained().expression(next);
}

function choice(ids: Occurrences, value: Choose<Child>): Choose<Child> {
    let arms = createList<Arm<Child>>();
    let miss = selected(ids, value.miss);
    for (let i: uint32 = 0; i < rowCount(value.arms); i += 1) {
        const arm = rowAt(value.arms, i);
        let keys = createList<Child>();
        let certain = rowCount(arm.keys) === 0;
        let possible = certain;
        for (let j: uint32 = 0; !certain && j < rowCount(arm.keys); j += 1) {
            const key: Child = rowAt(arm.keys, j);
            const answer = decision(ids, key);
            if (survives(ids, key)) {
                appendRow(keys, ids.child(key));
            }
            certain = answer ?? false;
            possible = possible || (answer ?? true);
        }
        const guard = arm.guard;
        const accepted = guard === null ? true : decision(ids, guard);
        const body = selected(ids, arm.body);
        if (!possible || !(accepted ?? true) || body === null) {
            continue;
        }
        const checked = guard !== null && survives(ids, guard) ? ids.child(guard) : null;
        appendRow(arms, new Arm<Child>(move(keys), checked, body));
        if (certain && (accepted ?? false)) {
            if (rowCount(arm.keys) !== 0) {
                miss = body;
            }
            break;
        }
    }
    return new Choose<Child>(ids.child(value.subject), move(arms), miss);
}

function protocol(ids: Occurrences, value: Protocol<Child>): Protocol<Child> {
    if (is<Elements>(value)) {
        return new Elements(binding(ids, value.index));
    }
    if (is<Cursor<Child>>(value)) {
        return new Cursor<Child>(ids.child(value.advance));
    }
    return is<Producer>(value) ? new Producer() : new Scalars();
}

function traversal(ids: Occurrences, value: Traversal<Child, Pause, Point>): Traversal<Child, Pause, Point> {
    const waiting = value.waiting;
    return new Traversal<Child, Pause, Point>(
        ids.child(value.source),
        protocol(ids, value.protocol),
        ids.point(value.request),
        waiting === null ? null : ids.pause(waiting),
        ids.binding(value.item),
        ids.point(value.deliver),
        ids.statement(value.body),
        ids.point(value.onContinue),
        ids.point(value.onBreak),
        ids.point(value.exhausted),
        optional(ids, value.close),
    );
}

export function statements(ids: Occurrences, rows: BodyRows): List<StatementRow> {
    const change: borrow<Specialization | Renumbering> = ids.change;
    let result = createList<StatementRow>();
    for (let i: uint32 = 0; i < rowCount(ids.source.statements); i += 1) {
        const id = new StatementRef(ids.source.owner, i);
        if (is<Renumbering>(change) && !change.retained().statement(id)) {
            continue;
        }
        appendRow(result, new StatementRow(ids.site(id, rows), statement(ids, id)));
    }
    return move(result);
}
