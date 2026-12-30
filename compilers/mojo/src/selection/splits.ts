import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import {
    AppendRange,
    Call,
    Cast,
    Coalesce,
    Compare,
    Conditional,
    Construct,
    type ConstructionPart,
    Element,
    type ExpressionKind,
    FunctionValue,
    Initializer,
    Interpolate,
    Negate,
    Prefix,
    Projection,
    Read,
    Scalar,
    ShortCircuit,
    Start,
    TypeTest,
    Wait,
} from "@core/bodies/expressions";
import {
    Branch,
    Choose,
    Cursor,
    Declare,
    Destructure,
    Evaluate,
    Loop,
    Offer,
    PatternCheck,
    Protected,
    type Protocol,
    ReturnValue,
    Sequence,
    Split,
    type StatementKind,
    Store,
    ThrowValue,
    Traversal,
    Update,
} from "@core/bodies/statements";
import { BindingRef, type StatementRef } from "@core/bodies/structure";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Invocation, SelectedBody } from "@program/targets/control/bodies";
import {
    FieldPath,
    type ItemDelivery,
    type Location,
    MoveValue,
    SelectOnly,
    type Suspension,
    type Use,
} from "@program/targets/control/events";

export class Splits {
    private readonly statements: Uint32Vector;
    private readonly bindings: Uint32Vector;

    constructor(statements: owned<Uint32Vector>, bindings: owned<Uint32Vector>) {
        this.statements = move(statements);
        this.bindings = move(bindings);
    }
    count(): uint32 {
        return this.bindings.count();
    }
    at(row: uint32, statement: StatementRef): uint32 | null {
        return this.statements.at(row) === statement.position ? this.bindings.at(row) : null;
    }
}

// The uses of a body in the order of the source.
class Walk {
    readonly body: borrow<SelectedBody, body>;
    order: uint32;
    // By binding: the order of its declaration and of its last whole use, and one for a field that is filled again.
    readonly declared: Uint32Vector;
    readonly whole: Uint32Vector;
    readonly refilled: Uint32Vector;
    // The owner of every field that leaves.
    readonly moves: Uint32Vector;
    // Statement, owner, start, and one if the statement itself moves the field.
    readonly sites: Uint32Vector;
    // First and last order of each loop.
    readonly loops: Uint32Vector;

    constructor(body: SelectedBody) {
        const count = rowCount(body.bindings);
        this.body = body;
        this.order = 0;
        this.declared = zeros(count);
        this.whole = zeros(count);
        this.refilled = zeros(count);
        this.moves = new Uint32Vector(0xffff_ffff);
        this.sites = new Uint32Vector(0xffff_ffff);
        this.loops = new Uint32Vector(0xffff_ffff);
    }
    next(this: mut<Walk>): uint32 {
        this.order += 1;
        return this.order;
    }
    declare(this: mut<Walk>, id: BindingRef | null): void {
        if (id !== null) {
            this.declared.replace(id.position, this.next());
        }
    }
}

function candidate(body: SelectedBody, position: uint32): boolean {
    const row = rowAt(body.bindings, position);
    return row.storage.partial && row.mode.owned() && row.name !== null;
}

export function splitsOf(body: SelectedBody): Splits | null {
    let found = false;
    for (let i: uint32 = 0; i < rowCount(body.bindings) && !found; i += 1) {
        found = candidate(body, i);
    }
    // A step of a frame writes its variables once for all of its segments.
    if (!found || body.canSuspend) {
        return null;
    }
    let walk = new Walk(body);
    visit(walk, body.root);
    let statements = new Uint32Vector(0xffff_ffff);
    let bindings = new Uint32Vector(0xffff_ffff);
    for (let i: uint32 = 0; i < walk.sites.count(); i += 4) {
        const owner = walk.sites.at(i + 1);
        if (
            candidate(body, owner) &&
            walk.refilled.at(owner) === 0 &&
            (walk.sites.at(i + 3) !== 0 || walk.whole.at(owner) < bound(walk, owner, walk.sites.at(i + 2)))
        ) {
            statements.append(walk.sites.at(i));
            bindings.append(owner);
        }
    }
    return bindings.count() === 0 ? null : new Splits(move(statements), move(bindings));
}

// The first order that a way through this statement can reach again.
function bound(walk: Walk, owner: uint32, start: uint32): uint32 {
    let first = start;
    for (let i: uint32 = 0; i < walk.loops.count(); i += 2) {
        const from = walk.loops.at(i);
        if (from <= start && start <= walk.loops.at(i + 1) && from > walk.declared.at(owner) && from < first) {
            first = from;
        }
    }
    return first;
}

function visit(walk: mut<Walk>, id: StatementRef): void {
    const row = walk.body.statement(id);
    if (!row.reachable) {
        return;
    }
    const start = walk.next();
    const before = walk.moves.count();
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = row.kind;
    let own = before;
    if (is<Loop<Use>>(node)) {
        visitLoop(walk, node);
    } else if (is<Traversal<Use, Suspension, ItemDelivery>>(node)) {
        own = visitTraversal(walk, node);
    } else {
        visitUses(walk, node);
        own = walk.moves.count();
        visitChildren(walk, node);
    }
    for (let i = before; i < walk.moves.count(); i += 1) {
        const owner = walk.moves.at(i);
        let known = walk.declared.at(owner) >= start;
        for (let j = before; j < i && !known; j += 1) {
            known = walk.moves.at(j) === owner;
        }
        if (!known) {
            walk.sites.append(id.position);
            walk.sites.append(owner);
            walk.sites.append(start);
            walk.sites.append(i < own && walk.whole.at(owner) < start ? 1 : 0);
        }
    }
}

function visitLoop(walk: mut<Walk>, node: Loop<Use>): void {
    if (node.initial !== null) {
        visit(walk, node.initial);
    }
    const from = walk.next();
    optional(walk, node.test);
    visit(walk, node.body);
    if (node.step !== null) {
        visit(walk, node.step);
    }
    walk.loops.append(from);
    walk.loops.append(walk.next());
}

function visitTraversal(walk: mut<Walk>, node: Traversal<Use, Suspension, ItemDelivery>): uint32 {
    use(walk, node.source);
    const own = walk.moves.count();
    const from = walk.next();
    const protocol: borrow<Protocol<Use>> = node.protocol;
    if (is<Cursor<Use>>(protocol)) {
        use(walk, protocol.advance);
    }
    walk.declare(node.item);
    visit(walk, node.body);
    optional(walk, node.close);
    walk.loops.append(from);
    walk.loops.append(walk.next());
    return own;
}

function visitUses(walk: mut<Walk>, node: StatementKind<Use, Suspension, ItemDelivery>): void {
    if (is<Evaluate<Use>>(node)) {
        use(walk, node.value);
    } else if (is<Declare<Use>>(node)) {
        optional(walk, node.initial);
        walk.declare(node.binding);
    } else if (is<Destructure<Use>>(node)) {
        use(walk, node.source);
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part = rowAt(node.parts, i);
            optional(walk, part.selector);
            walk.declare(part.binding);
        }
    } else if (is<PatternCheck<Use>>(node)) {
        use(walk, node.limit);
    } else if (is<Store<Use>>(node)) {
        written(walk, node.place);
        use(walk, node.place);
        use(walk, node.value);
    } else if (is<Update<Use>>(node)) {
        written(walk, node.place);
        use(walk, node.place);
        use(walk, node.right);
    } else if (is<Split<Use>>(node)) {
        use(walk, node.source);
        use(walk, node.at);
    } else if (is<Branch<Use>>(node)) {
        use(walk, node.test);
    } else if (is<Choose<Use>>(node)) {
        use(walk, node.subject);
        for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
            const arm = rowAt(node.arms, i);
            all(walk, arm.keys);
            optional(walk, arm.guard);
        }
    } else if (is<ReturnValue<Use>>(node)) {
        optional(walk, node.value);
    } else if (is<ThrowValue<Use>>(node)) {
        use(walk, node.error);
    } else if (is<Offer<Use, Suspension>>(node)) {
        use(walk, node.value);
    }
}

function visitChildren(walk: mut<Walk>, node: StatementKind<Use, Suspension, ItemDelivery>): void {
    if (is<Sequence>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
            visit(walk, rowAt(node.children, i));
        }
    } else if (is<Branch<Use>>(node)) {
        visit(walk, node.yes);
        if (node.no !== null) {
            visit(walk, node.no);
        }
    } else if (is<Choose<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
            visit(walk, rowAt(node.arms, i).body);
        }
        if (node.miss !== null) {
            visit(walk, node.miss);
        }
    } else if (is<Protected>(node)) {
        visit(walk, node.body);
        const handler = node.handler;
        if (handler !== null) {
            walk.declare(handler.error);
            visit(walk, handler.body);
        }
        if (node.finalizer !== null) {
            visit(walk, node.finalizer);
        }
    }
}

function written(walk: mut<Walk>, target: Use): void {
    const place: borrow<Location | null> = target.place;
    if (place !== null && is<BindingRef>(place.root)) {
        walk.refilled.replace(place.root.position, 1);
    }
}

function optional(walk: mut<Walk>, input: Use | null): void {
    if (input !== null) {
        use(walk, input);
    }
}

function all(walk: mut<Walk>, inputs: List<Use>): void {
    for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
        use(walk, rowAt(inputs, i));
    }
}

function use(walk: mut<Walk>, input: Use): void {
    const row = walk.body.expression(input.expression);
    if (!row.reachable) {
        return;
    }
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Read>(node)) {
        if (is<BindingRef>(node.root) && !is<SelectOnly>(input.access)) {
            walk.whole.replace(node.root.position, walk.next());
        }
        return;
    }
    const place: borrow<Location | null> = row.place;
    if (
        is<MoveValue>(input.access) &&
        place !== null &&
        is<BindingRef>(place.root) &&
        rowCount(place.path) === 1 &&
        is<FieldPath>(rowAt(place.path, 0))
    ) {
        walk.moves.append(place.root.position);
    }
    operands(walk, node);
}

function operands(walk: mut<Walk>, node: ExpressionKind<Use, Invocation, Suspension>): void {
    if (is<Projection<Use>>(node)) {
        use(walk, node.base);
        if (is<Element<Use>>(node.part)) {
            use(walk, node.part.selector);
        }
    } else if (is<TypeTest<Use> | Cast<Use> | Negate<Use>>(node)) {
        use(walk, node.value);
    } else if (is<Scalar<Use>>(node)) {
        use(walk, node.left);
        optional(walk, node.right);
    } else if (is<Compare<Use>>(node)) {
        use(walk, node.left);
        use(walk, node.right);
    } else if (is<Prefix<Use>>(node)) {
        all(walk, node.effects);
        use(walk, node.result);
    } else if (is<Conditional<Use>>(node)) {
        use(walk, node.test);
        use(walk, node.yes);
        use(walk, node.no);
    } else if (is<ShortCircuit<Use>>(node)) {
        use(walk, node.left);
        use(walk, node.right);
    } else if (is<Coalesce<Use>>(node)) {
        use(walk, node.left);
        use(walk, node.fallback);
    } else if (is<Construct<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part: borrow<ConstructionPart<Use>> = rowAt(node.parts, i);
            if (is<Initializer<Use>>(part)) {
                use(walk, part.value);
            } else if (is<AppendRange<Use>>(part)) {
                use(walk, part.source);
            } else {
                use(walk, part.source);
                for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                    use(walk, rowAt(part.fields, j).value);
                }
            }
        }
    } else if (is<Interpolate<Use>>(node)) {
        all(walk, node.parts);
    } else if (is<FunctionValue<Use>>(node)) {
        all(walk, node.captures);
    } else if (is<Call<Use, Invocation>>(node)) {
        optional(walk, node.callee);
        optional(walk, node.receiver);
        all(walk, node.inputs);
    } else if (is<Start<Use> | Wait<Use, Suspension>>(node)) {
        use(walk, node.task);
    }
}
