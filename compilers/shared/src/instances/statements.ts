import { Specialization } from "./occurrences.js";
import type { borrow, mut } from "../platform/core.js";
import type { BodyRows } from "../core/bodies/body.js";
import { Child, ExpressionRow, type Pause, Site, StatementRow } from "../core/bodies/links.js";
import {
    SplitBindings,
    LoopControl,
    LoopTest,
    TraversalBounds,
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
    PatternCheck,
    PatternDelivery,
    Producer,
    Protected,
    ProtectedOffers,
    ProtectedParts,
    type Protocol,
    ReturnValue,
    Scalars,
    Sequence,
    Split,
    type StatementKind,
    Store,
    StorePoints,
    StoreCondition,
    StoreOperand,
    ThrowValue,
    Traversal,
    Update,
    UpdatePoints,
} from "../core/bodies/statements.js";
import { Literal, Prefix } from "../core/bodies/expressions.js";
import type { ConstantId } from "../core/storage/constant.js";
import type { Origin } from "../core/storage/origin.js";
import { ownedPassing } from "../types/rows/type-rows.js";
import {
    Point,
    type BindingRef,
    ExpressionRef,
    StatementRef,
    type BodyStamp,
    type ScopeRef,
    Enter,
    Complete,
    Test,
    Observe,
    type Phase,
} from "../core/bodies/structure.js";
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
    return new Destructure<Child>(
        ids.child(value.source),
        move(parts),
        ids.point(value.complete),
        binding(ids, value.count),
        binding(ids, value.skipped),
    );
}

function store(ids: Occurrences, value: Store<Child>): Evaluate<Child> | Store<Child> {
    const place = ids.child(value.place);
    const test = value.condition;
    let condition: StoreCondition | null = null;
    if (test !== null) {
        const change: borrow<Specialization | Renumbering> = ids.change;
        if (is<Renumbering>(change) && change.retained().choice(test.decision) !== null) {
            if (!survives(ids, value.value)) {
                return new Evaluate<Child>(place);
            }
        } else {
            condition = new StoreCondition(ids.point(test.old), test.presence, ids.point(test.decision), test.when);
        }
    }
    const previous = value.previous;
    return new Store<Child>(
        place,
        ids.child(value.value),
        new StorePoints(ids.point(value.replace), ids.point(value.install)),
        condition,
        previous === null ? null : new StoreOperand(ids.point(previous.old), ids.binding(previous.saved)),
    );
}

function statement(ids: Occurrences, id: StatementRef, extra: mut<Additions>): StatementKind<Child, Pause, Point> {
    const value: borrow<StatementKind<Child, Pause, Point>> = rowAt(ids.source.statements, id.position).kind;
    if (is<Sequence>(value)) {
        return sequence(ids, value);
    }
    if (is<Evaluate<Child>>(value)) {
        return new Evaluate<Child>(ids.child(value.value));
    }
    if (is<Declare<Child>>(value)) {
        const change: borrow<Specialization | Renumbering> = ids.change;
        const initial = value.initial;
        if (initial !== null && is<Renumbering>(change) && !change.retained().binding(value.binding)) {
            return new Evaluate<Child>(ids.child(initial));
        }
        return new Declare<Child>(ids.binding(value.binding), optional(ids, value.initial), ids.point(value.complete));
    }
    if (is<Destructure<Child>>(value)) {
        return pattern(ids, value);
    }
    if (is<PatternCheck<Child>>(value)) {
        const delivery = value.delivery;
        const selected =
            delivery === null
                ? null
                : new PatternDelivery(
                      ids.binding(delivery.staged),
                      ids.binding(delivery.binding),
                      ids.point(delivery.acquire),
                  );
        return new PatternCheck<Child>(ids.child(value.limit), value.index, ids.point(value.check), selected);
    }
    if (is<Store<Child>>(value)) {
        return store(ids, value);
    }
    if (is<Update<Child>>(value)) {
        return new Update<Child>(
            ids.child(value.place),
            ids.point(value.old),
            ids.child(value.right),
            value.operation,
            new UpdatePoints(
                ids.point(value.compute),
                ids.point(value.replace),
                ids.point(value.install),
                binding(ids, value.saved),
            ),
        );
    }
    if (is<Split<Child>>(value)) {
        return new Split<Child>(
            ids.child(value.source),
            ids.child(value.at),
            new SplitBindings(ids.binding(value.left), ids.binding(value.right), value.mode),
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
        return choice(ids, id, value, extra);
    }
    if (is<Loop<Child>>(value)) {
        const test = value.test;
        const exhausted = value.exhausted;
        const body = selected(ids, value.body);
        const origin = rowAt(ids.source.statements, value.body.position).site.origin;
        return new Loop<Child>(
            selected(ids, value.initial),
            test === null ? null : extra.predicate(ids, test),
            new LoopTest(value.testAfterBody, exhausted === null ? null : ids.point(exhausted)),
            new LoopControl(
                body === null ? extra.empty(ids.statement(id).owner, origin) : body,
                ids.point(value.onContinue),
                ids.point(value.onBreak),
            ),
            selected(ids, value.step),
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
        const parts = new ProtectedParts(ids.statement(value.body), caught, selected(ids, value.finalizer));
        return new Protected(parts, false, new ProtectedOffers(false, false, false), ids.point(value.after));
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
    return new Offer<Child, Pause>(ids.child(value.value), ids.point(value.transfer), ids.pause(value.waiting));
}

function survives(ids: Occurrences, child: Child): boolean {
    const change: borrow<Specialization | Renumbering> = ids.change;
    if (!is<Renumbering>(change)) {
        return true;
    }
    const next = change.retained().forward(child.expression);
    return is<ExpressionRef>(next) && change.retained().expression(next);
}

class Additions {
    private readonly first: uint32;
    private values: mut<List<ExpressionRow>, values>;
    private readonly fallback: ConstantId | null;
    private blanks: List<Origin>;

    constructor(first: uint32, values: mut<List<ExpressionRow>>, fallback: ConstantId | null) {
        this.first = first;
        this.values = values;
        this.fallback = fallback;
        this.blanks = createList<Origin>();
    }

    predicate(this: mut<Additions>, ids: Occurrences, value: Child): Child {
        if (decision(ids, value) ?? true) {
            return ids.child(value);
        }
        const fallback = this.fallback;
        if (fallback === null) {
            throw new Error("Missing predicate constant");
        }
        const row = rowAt(ids.source.expressions, value.expression.position);
        const owner = ids.statement(ids.source.root).owner;
        const predicate = new ExpressionRef(owner, rowCount(this.values));
        let phases = createList<Phase>();
        appendRow<Phase>(phases, new Observe());
        const test = new Point(predicate, rowCount(phases));
        appendRow<Phase>(phases, new Test());
        const site = new Site(row.site.origin, move(phases));
        if (survives(ids, value)) {
            const literal = new ExpressionRef(owner, predicate.position + 1);
            let observations = createList<Phase>();
            appendRow<Phase>(observations, new Observe());
            const result = new Child(literal, ownedPassing, new Point(literal, 0), null);
            let effects = createList<Child>();
            appendRow(effects, ids.child(value));
            appendRow(this.values, new ExpressionRow(move(site), row.type, new Prefix<Child>(move(effects), result)));
            const leaf = new Site(row.site.origin, move(observations));
            appendRow(this.values, new ExpressionRow(move(leaf), row.type, new Literal(fallback)));
        } else {
            appendRow(this.values, new ExpressionRow(move(site), row.type, new Literal(fallback)));
        }
        return new Child(predicate, ownedPassing, test, test);
    }

    empty(this: mut<Additions>, owner: BodyStamp, origin: Origin): StatementRef {
        const id = new StatementRef(owner, this.first + rowCount(this.blanks));
        appendRow(this.blanks, origin);
        return id;
    }

    finish(result: mut<List<StatementRow>>, scope: ScopeRef): void {
        for (let i: uint32 = 0; i < rowCount(this.blanks); i += 1) {
            const id = new StatementRef(scope.owner, this.first + i);
            let phases = createList<Phase>();
            appendRow<Phase>(phases, new Enter());
            appendRow<Phase>(phases, new Complete());
            const site = new Site(rowAt(this.blanks, i), move(phases));
            const block = new Sequence(scope, createList<StatementRef>(), new Point(id, 0), new Point(id, 1));
            appendRow(result, new StatementRow(move(site), move(block), null));
        }
    }
}

function labels(ids: Occurrences, keys: uint32, constants: List<ConstantId> | null): List<ConstantId> | null {
    if (constants === null) {
        return null;
    }
    if (keys === 0 || keys !== rowCount(constants)) {
        throw new Error("Invalid arm constant count");
    }
    const change: borrow<Specialization | Renumbering> = ids.change;
    let result = createList<ConstantId>();
    for (let i: uint32 = 0; i < keys; i += 1) {
        const id = rowAt(constants, i);
        appendRow(result, is<Specialization>(change) ? change.map.constant(id) : id);
    }
    return move(result);
}

function labelPoints(ids: Occurrences, arm: Arm<Child>): List<Point> | null {
    const points: borrow<List<Point> | null> = arm.labelPoints;
    if (points === null) {
        return null;
    }
    let result = createList<Point>();
    for (let i: uint32 = 0; i < rowCount(points); i += 1) {
        const point = ids.labelPoint(rowAt(points, i));
        if (point !== null) {
            appendRow(result, point);
        }
    }
    return move(result);
}

function choice(ids: Occurrences, id: StatementRef, value: Choose<Child>, extra: mut<Additions>): Choose<Child> {
    let arms = createList<Arm<Child>>();
    const change: borrow<Specialization | Renumbering> = ids.change;
    if (is<Renumbering>(change)) {
        const cases = change.retained().cases(id);
        for (let i: uint32 = 0; i < rowCount(cases.arms); i += 1) {
            const arm = rowAt(cases.arms, i);
            let keys = createList<Child>();
            for (let j: uint32 = 0; j < rowCount(arm.keys); j += 1) {
                appendRow(keys, extra.predicate(ids, rowAt(arm.keys, j)));
            }
            const guard = arm.guard;
            const checked = guard === null ? null : extra.predicate(ids, guard);
            const next = arm.body;
            const body =
                next === null
                    ? extra.empty(ids.statement(id).owner, rowAt(ids.source.statements, id.position).site.origin)
                    : ids.statement(next);
            const points = arm.constants === null ? null : labelPoints(ids, rowAt(value.arms, arm.original));
            appendRow(
                arms,
                new Arm<Child>(move(keys), checked, body, labels(ids, rowCount(arm.keys), arm.constants), move(points)),
            );
        }
        return new Choose<Child>(ids.child(value.subject), move(arms), selected(ids, cases.miss));
    }
    for (let i: uint32 = 0; i < rowCount(value.arms); i += 1) {
        const arm = rowAt(value.arms, i);
        let keys = createList<Child>();
        for (let j: uint32 = 0; j < rowCount(arm.keys); j += 1) {
            appendRow(keys, ids.child(rowAt(arm.keys, j)));
        }
        appendRow(
            arms,
            new Arm<Child>(
                move(keys),
                optional(ids, arm.guard),
                ids.statement(arm.body),
                labels(ids, rowCount(arm.keys), arm.constants),
                labelPoints(ids, arm),
            ),
        );
    }
    return new Choose<Child>(ids.child(value.subject), move(arms), selected(ids, value.miss));
}

function protocol(ids: Occurrences, value: Protocol<Child>): Protocol<Child> {
    if (is<Elements>(value)) {
        return new Elements(binding(ids, value.index));
    }
    if (is<Cursor<Child>>(value)) {
        return new Cursor<Child>(ids.child(value.advance));
    }
    return is<Producer>(value) ? new Producer() : new Scalars(binding(ids, value.index));
}

function traversal(ids: Occurrences, value: Traversal<Child, Pause, Point>): Traversal<Child, Pause, Point> {
    const waiting = value.waiting;
    return new Traversal<Child, Pause, Point>(
        ids.child(value.source),
        protocol(ids, value.protocol),
        waiting === null ? null : ids.pause(waiting),
        new TraversalBounds<Point>(
            ids.point(value.request),
            ids.binding(value.item),
            ids.point(value.deliver),
            ids.point(value.exhausted),
            new LoopControl(ids.statement(value.body), ids.point(value.onContinue), ids.point(value.onBreak)),
        ),
        optional(ids, value.close),
    );
}

export function statements(
    ids: Occurrences,
    rows: BodyRows,
    values: mut<List<ExpressionRow>>,
    fallback: ConstantId | null,
): List<StatementRow> {
    const change: borrow<Specialization | Renumbering> = ids.change;
    let first = rowCount(ids.source.statements);
    if (is<Renumbering>(change) && change.retained().needsFalse()) {
        while (first !== 0) {
            const last = new StatementRef(ids.source.owner, first - 1);
            if (change.retained().statement(last)) {
                first = ids.statement(last).position + 1;
                break;
            }
            first -= 1;
        }
    }
    let extra = new Additions(first, values, fallback);
    let result = createList<StatementRow>();
    for (let i: uint32 = 0; i < rowCount(ids.source.statements); i += 1) {
        const id = new StatementRef(ids.source.owner, i);
        if (is<Renumbering>(change) && !change.retained().statement(id)) {
            continue;
        }
        const site = ids.site(id, rows);
        const kind = statement(ids, id, extra);
        const original = rowAt(ids.source.statements, i).destination;
        const destination =
            !is<Store<Child> | Update<Child>>(kind) || original === null
                ? null
                : is<Renumbering>(change)
                  ? change.place(original)
                  : original;
        appendRow(result, new StatementRow(move(site), move(kind), destination));
    }
    const root: borrow<StatementKind<Child, Pause, Point>> = rowAt(
        ids.source.statements,
        ids.source.root.position,
    ).kind;
    if (!is<Sequence>(root)) {
        throw new Error("Missing root sequence");
    }
    extra.finish(result, ids.scope(root.scope));
    return move(result);
}
