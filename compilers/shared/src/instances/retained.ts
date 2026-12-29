import { expressionInputs, statementInputs } from "../core/bodies/children.js";
import type { Protocol, StatementKind } from "../core/bodies/statements.js";
import type { ExpressionKind } from "../core/bodies/expressions.js";
import type { borrow } from "../platform/core.js";
import type { Target } from "../core/operations/call.js";
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { type Child, type Pause, type OpenScalar, type Structure } from "../core/bodies/links.js";
import {
    BindingRef,
    BodyStamp,
    ExpressionRef,
    type Occurrence,
    type Point,
    ScopeRef,
    StatementRef,
} from "../core/bodies/structure.js";
import { Coalesce, Conditional, Construct, FieldGroup, Read, ShortCircuit } from "../core/bodies/expressions.js";
import {
    Branch,
    Choose,
    Declare,
    Destructure,
    Elements,
    Loop,
    Protected,
    Sequence,
    Split,
    Traversal,
} from "../core/bodies/statements.js";
import type { OperationRow } from "../core/operations/operation.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Kept } from "./kept.js";

function within(owner: BodyStamp, source: BodyStamp, position: uint32, count: uint32): uint32 {
    if (owner.serial !== source.serial || position >= count) {
        throw new Error("Foreign or missing structural row during selection");
    }
    return position;
}

export function checked(owner: BodyStamp, id: Occurrence | BindingRef | ScopeRef, count: uint32): uint32 {
    if (is<StatementRef>(id)) {
        return within(owner, id.owner, id.position, count);
    }
    if (is<ExpressionRef>(id)) {
        return within(owner, id.owner, id.position, count);
    }
    if (is<ScopeRef>(id)) {
        return within(owner, id.owner, id.position, count);
    }
    return within(owner, id.owner, id.position, count);
}

function mark(marks: mut<Uint32Vector>, i: uint32, value: uint32): void {
    if (marks.at(i) < value) {
        marks.replace(i, value);
    }
}

// Propagate effects up the containment edges, independently of allocation order.
// A known test may still contain a call, a failing access or an earlier move.
function effects(source: Structure, live: mut<Uint32Vector>, statements: mut<Uint32Vector>): void {
    let parent = zeros(rowCount(source.expressions));
    for (let i: uint32 = 0; i < parent.count(); i += 1) {
        let inputs = expressionInputs(rowAt(source.expressions, i));
        while (rowCount(inputs) !== 0) {
            const child = popRow(inputs).expression;
            checked(source.owner, child, parent.count());
            if (parent.at(child.position) !== 0) {
                throw new Error("Two parents of an evaluation");
            }
            parent.replace(child.position, i + 1);
        }
    }
    for (let i: uint32 = 0; i < live.count(); i += 1) {
        const value = live.at(i);
        let next = parent.at(i);
        while (next !== 0 && live.at(next - 1) < value) {
            live.replace(next - 1, value);
            next = parent.at(next - 1);
        }
    }
    for (let i: uint32 = 0; i < statements.count(); i += 1) {
        const inputs = statementInputs(rowAt(source.statements, i));
        for (let j: uint32 = 0; j < rowCount(inputs); j += 1) {
            const child: Child = rowAt(inputs, j);
            const at = checked(source.owner, child.expression, live.count());
            mark(statements, i, live.at(at));
        }
    }
}

function resolve(marks: Uint32Vector, index: uint32): uint32 {
    let at = index;
    let left = marks.count();
    while (marks.at(at) > 1) {
        if (left === 0) {
            throw new Error("Cyclic folded child");
        }
        at = marks.at(at) - 2;
        left -= 1;
    }
    return at;
}

export class Retained {
    private readonly owner: BodyStamp;
    // Zero is absent, one is kept, larger entries forward to position + 2.
    private statements: Uint32Vector;
    private expressions: Uint32Vector;
    private bindings: Uint32Vector;
    private scopes: Uint32Vector;
    private decisions: PairIndex;
    private quiet: Uint32Vector;
    private intact: boolean;

    constructor(source: Structure, kept: Kept) {
        this.owner = source.owner;
        this.statements = zeros(rowCount(source.statements));
        this.expressions = zeros(rowCount(source.expressions));
        this.bindings = zeros(rowCount(source.bindings));
        this.scopes = zeros(rowCount(source.scopes));
        this.decisions = new PairIndex();
        this.quiet = zeros(rowCount(source.statements));
        this.intact = true;
        let values = zeros(rowCount(source.expressions));
        let blocks = zeros(rowCount(source.statements));
        this.index(source, kept, values, blocks);
        effects(source, values, blocks);
        let waiting = createList<Occurrence>();
        this.queue(source.root, waiting);
        while (rowCount(waiting) !== 0) {
            const node: Occurrence = popRow(waiting);
            if (is<StatementRef>(node)) {
                this.visit(source, node, blocks, values, waiting);
            } else {
                this.value(source, node, values, waiting);
            }
        }
        const statements = finish(this.statements);
        const expressions = finish(this.expressions);
        this.intact = this.intact && statements && expressions;
    }

    private index(
        this: mut<Retained>,
        source: Structure,
        kept: Kept,
        values: mut<Uint32Vector>,
        blocks: mut<Uint32Vector>,
    ): void {
        for (let i: uint32 = 0; i < rowCount(source.links); i += 1) {
            const id = new Id<OperationRow>(i);
            const point = rowAt(source.links, i).point;
            const node = point.node;
            const state: uint32 = kept.has(id) ? 3 : kept.visited(id) ? 2 : 1;
            if (state !== 3 || kept.width(id) !== 1) {
                this.intact = false;
            }
            if (is<ExpressionRef>(node)) {
                checked(this.owner, node, values.count());
                mark(values, node.position, state);
                const answer = kept.chosen(id);
                if (answer !== null && this.decisions.insert(node.position, point.phase, answer ? 1 : 0) !== null) {
                    throw new Error("Two choices at one evaluation point");
                }
            } else {
                checked(this.owner, node, blocks.count());
                mark(blocks, node.position, state);
                if (!kept.handles(id)) {
                    this.quiet.replace(node.position, 1);
                }
            }
        }
    }

    private queue(this: mut<Retained>, id: Occurrence | null, waiting: mut<List<Occurrence>>): void {
        if (id === null) {
            return;
        }
        if (is<StatementRef>(id)) {
            checked(this.owner, id, this.statements.count());
            if (this.statements.at(id.position) !== 0) {
                return;
            }
            this.statements.replace(id.position, 1);
        } else {
            checked(this.owner, id, this.expressions.count());
            if (this.expressions.at(id.position) !== 0) {
                return;
            }
            this.expressions.replace(id.position, 1);
        }
        appendRow(waiting, id);
    }

    private use(this: mut<Retained>, child: Child | null, waiting: mut<List<Occurrence>>): void {
        if (child !== null) {
            this.queue(child.expression, waiting);
        }
    }

    private local(this: mut<Retained>, id: BindingRef | null): void {
        if (id !== null) {
            checked(this.owner, id, this.bindings.count());
            this.bindings.replace(id.position, 1);
        }
    }

    private answer(value: Child): boolean | null {
        return value.decision === null ? null : this.choice(value.decision);
    }

    private value(
        this: mut<Retained>,
        source: Structure,
        id: ExpressionRef,
        live: Uint32Vector,
        waiting: mut<List<Occurrence>>,
    ): void {
        const row = rowAt(source.expressions, id.position);
        const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar> = row.kind;
        if (is<Conditional<Child> | ShortCircuit<Child> | Coalesce<Child>>(op)) {
            const test = is<Conditional<Child>>(op) ? op.test : is<ShortCircuit<Child>>(op) ? op.left : op.left;
            const answer = this.answer(test);
            if (answer !== null) {
                const result = is<Conditional<Child>>(op)
                    ? answer
                        ? op.yes
                        : op.no
                    : is<ShortCircuit<Child>>(op)
                      ? answer === op.decisive
                          ? op.left
                          : op.right
                      : answer
                        ? op.left
                        : op.fallback;
                this.use(result, waiting);
                if (
                    test.expression.position !== result.expression.position &&
                    live.at(test.expression.position) === 3
                ) {
                    this.use(test, waiting);
                } else {
                    this.expressions.replace(id.position, result.expression.position + 2);
                }
                return;
            }
        }
        if (is<Read>(op)) {
            const root = op.root;
            if (is<BindingRef>(root)) {
                this.local(root);
            }
        } else if (is<Construct<Child>>(op)) {
            this.local(op.receiver);
            for (let i: uint32 = 0; i < rowCount(op.parts); i += 1) {
                const part = rowAt(op.parts, i);
                if (is<FieldGroup<Child>>(part)) {
                    this.local(part.binding);
                }
            }
        }
        let inputs = expressionInputs(row);
        while (rowCount(inputs) !== 0) {
            this.use(popRow(inputs), waiting);
        }
    }

    private choose(this: mut<Retained>, op: Choose<Child>, values: Uint32Vector, waiting: mut<List<Occurrence>>): void {
        this.use(op.subject, waiting);
        for (let i: uint32 = 0; i < rowCount(op.arms); i += 1) {
            const arm = rowAt(op.arms, i);
            let certain = rowCount(arm.keys) === 0;
            let possible = certain;
            for (let j: uint32 = 0; !certain && j < rowCount(arm.keys); j += 1) {
                const key: Child = rowAt(arm.keys, j);
                const answer = this.answer(key);
                if (answer === null || values.at(key.expression.position) === 3) {
                    this.use(key, waiting);
                }
                certain = answer ?? false;
                possible = possible || (answer ?? true);
            }
            if (!possible) {
                continue;
            }
            const guard = arm.guard;
            if (guard !== null) {
                const answer = this.answer(guard);
                if (answer === null || values.at(guard.expression.position) === 3) {
                    this.use(guard, waiting);
                }
                if (!(answer ?? true)) {
                    continue;
                }
                certain = certain && (answer ?? false);
            }
            this.queue(arm.body, waiting);
            if (certain) {
                return;
            }
        }
        this.queue(op.miss, waiting);
    }

    private visit(
        this: mut<Retained>,
        source: Structure,
        id: StatementRef,
        blocks: Uint32Vector,
        values: Uint32Vector,
        waiting: mut<List<Occurrence>>,
    ): void {
        const row = rowAt(source.statements, id.position);
        const op: borrow<StatementKind<Child, Pause, Point>> = row.kind;
        if (!is<Branch<Child> | Choose<Child>>(op)) {
            let inputs = statementInputs(row);
            while (rowCount(inputs) !== 0) {
                this.use(popRow(inputs), waiting);
            }
        }
        if (is<Sequence>(op)) {
            checked(this.owner, op.scope, this.scopes.count());
            this.scopes.replace(op.scope.position, 1);
            for (let i: uint32 = 0; i < rowCount(op.children); i += 1) {
                const child: StatementRef = rowAt(op.children, i);
                if (blocks.at(checked(this.owner, child, blocks.count())) !== 1) {
                    this.queue(child, waiting);
                }
            }
        } else if (is<Declare<Child>>(op)) {
            this.local(op.binding);
        } else if (is<Destructure<Child>>(op)) {
            for (let i: uint32 = 0; i < rowCount(op.parts); i += 1) {
                this.local(rowAt(op.parts, i).binding);
            }
        } else if (is<Split<Child>>(op)) {
            this.local(op.left);
            this.local(op.right);
        } else if (is<Branch<Child>>(op)) {
            const test = this.answer(op.test);
            if (test === null) {
                this.use(op.test, waiting);
                this.queue(op.yes, waiting);
                this.queue(op.no, waiting);
            } else {
                const selected = test ? op.yes : op.no;
                this.queue(selected, waiting);
                if (values.at(op.test.expression.position) === 3) {
                    this.use(op.test, waiting);
                } else {
                    this.statements.replace(id.position, selected === null ? 0 : selected.position + 2);
                }
            }
        } else if (is<Choose<Child>>(op)) {
            this.choose(op, values, waiting);
        } else if (is<Loop<Child>>(op)) {
            this.queue(op.initial, waiting);
            this.queue(op.body, waiting);
            this.queue(op.step, waiting);
        } else if (is<Traversal<Child, Pause, Point>>(op)) {
            const protocol: borrow<Protocol<Child>> = op.protocol;
            if (is<Elements>(protocol)) {
                this.local(protocol.index);
            }
            this.local(op.item);
            this.queue(op.body, waiting);
        } else if (is<Protected>(op)) {
            this.queue(op.body, waiting);
            const handler = op.handler;
            if (handler !== null && this.handler(id)) {
                this.local(handler.error);
                this.queue(handler.body, waiting);
            } else if (op.finalizer === null) {
                this.statements.replace(id.position, op.body.position + 2);
            }
            this.queue(op.finalizer, waiting);
        }
    }

    statement(id: StatementRef): boolean {
        checked(this.owner, id, this.statements.count());
        return this.statements.at(id.position) === 1;
    }

    expression(id: ExpressionRef): boolean {
        checked(this.owner, id, this.expressions.count());
        return this.expressions.at(id.position) === 1;
    }

    binding(id: BindingRef): boolean {
        checked(this.owner, id, this.bindings.count());
        return this.bindings.at(id.position) !== 0;
    }

    scope(id: ScopeRef): boolean {
        checked(this.owner, id, this.scopes.count());
        return this.scopes.at(id.position) !== 0;
    }

    choice(test: Point): boolean | null {
        const node = test.node;
        if (!is<ExpressionRef>(node)) {
            throw new Error("A decision must be on its evaluating child");
        }
        checked(this.owner, node, this.expressions.count());
        const result = this.decisions.lookup(node.position, test.phase);
        return result === null ? null : result !== 0;
    }

    handler(id: StatementRef): boolean {
        checked(this.owner, id, this.statements.count());
        return this.quiet.at(id.position) === 0;
    }

    forward(id: Occurrence): Occurrence {
        if (is<StatementRef>(id)) {
            checked(this.owner, id, this.statements.count());
            return new StatementRef(this.owner, resolve(this.statements, id.position));
        }
        checked(this.owner, id, this.expressions.count());
        return new ExpressionRef(this.owner, resolve(this.expressions, id.position));
    }

    storage(this: mut<Retained>, source: Structure, slots: mut<Uint32Vector>, scopes: mut<Uint32Vector>): void {
        for (let i: uint32 = 0; i < rowCount(source.bindings); i += 1) {
            const local = rowAt(source.bindings, i);
            if (local.binding.position !== i) {
                throw new Error("Invalid local column");
            }
            if (this.binding(local.binding) || slots.at(local.slot.position) !== 0) {
                this.local(local.binding);
                slots.replace(local.slot.position, 1);
                checked(this.owner, local.scope, this.scopes.count());
                this.scopes.replace(local.scope.position, 1);
            }
        }
        let closed = zeros(this.scopes.count());
        for (let i: uint32 = 0; i < this.scopes.count(); i += 1) {
            const row = rowAt(source.scopes, i);
            if (row.scope.position !== i) {
                throw new Error("Invalid scope column");
            }
            if (!this.scope(row.scope) && scopes.at(row.proof.position) === 0) {
                continue;
            }
            let next: ScopeRef | null = row.scope;
            let left = this.scopes.count();
            while (next !== null && closed.at(checked(this.owner, next, this.scopes.count())) === 0) {
                if (left === 0) {
                    throw new Error("Cyclic scope parent");
                }
                left -= 1;
                const item = rowAt(source.scopes, next.position);
                scopes.replace(item.proof.position, 1);
                this.scopes.replace(next.position, 1);
                next = item.parent;
            }
            next = row.scope;
            while (next !== null && closed.at(next.position) === 0) {
                closed.replace(next.position, 1);
                next = rowAt(source.scopes, next.position).parent;
            }
        }
    }

    complete(): boolean {
        return this.intact;
    }
}

function finish(marks: mut<Uint32Vector>): boolean {
    let intact = true;
    for (let i: uint32 = 0; i < marks.count(); i += 1) {
        if (marks.at(i) !== 1) {
            intact = false;
        }
        if (marks.at(i) > 1) {
            const target = resolve(marks, i);
            let at = i;
            while (marks.at(at) > 1 && marks.at(at) !== target + 2) {
                const next = marks.at(at) - 2;
                marks.replace(at, target + 2);
                at = next;
            }
        }
    }
    return intact;
}
