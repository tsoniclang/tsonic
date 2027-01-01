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
    BreakLoop,
    Choose,
    ContinueLoop,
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
import { BindingRef, type StatementRef, ExpressionRef } from "@core/bodies/structure";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import {
    Device,
    ConstructorBody,
    type Form,
    type Invocation,
    type SelectedBody,
} from "@program/targets/control/bodies";
import {
    ArmPath,
    FieldPath,
    type ItemDelivery,
    type Location,
    MoveValue,
    SelectOnly,
    type Suspension,
    type Use,
} from "@program/targets/control/events";

// The statements and uses of a body in the order of the source.
export class Order {
    order: uint32;
    // By binding: the order of its declaration, of its last whole use and of the last store into it.
    declared: Uint32Vector;
    whole: Uint32Vector;
    refilled: Uint32Vector;
    writesThrough: Uint32Vector;
    handoffs: List<StatementRef>;
    calls: List<ExpressionRef>;
    // The owner of every field that leaves.
    moves: Uint32Vector;
    movedFields: Uint32Vector;
    paths: List<ExpressionRef>;
    // Binding, first field (or a whole replacement), order.
    writes: Uint32Vector;
    // Types made from fields, opened by a whole transfer, or supplied as a zero on device.
    assemblies: Uint32Vector;
    transfers: Uint32Vector;
    zeros: Uint32Vector;
    // Statement, owner, start, direct move, first field, selected expression.
    sites: Uint32Vector;
    // Statement, first and last order of each loop.
    loops: Uint32Vector;
    // Order, target loop, and one for a continue.
    jumps: Uint32Vector;
    // Order and binding of each move out of an owner and each store into it.
    changes: Uint32Vector;
    // The waits so far. Then position and one for an expression of each choice with a wait in a branch, and of each handler with
    // a wait.
    waits: uint32;
    paused: Uint32Vector;
    // By binding: one if an operand is saved in it.
    saved: Uint32Vector;
    // The reachable constructor stores and borrowed returns.
    retained: List<StatementRef>;
    // The reachable finalizers.
    finalizers: List<StatementRef>;
    // The object of a constructor, its first whole use, and the outermost statement with that use and its start.
    private readonly receiver: BindingRef | null;
    private first: uint32;
    private joint: StatementRef | null;
    private start: uint32;

    constructor(body: SelectedBody) {
        const count = rowCount(body.bindings);
        const form: borrow<Form> = body.form;
        this.receiver = is<ConstructorBody>(form) ? form.receiver : null;
        this.first = 0;
        this.joint = null;
        this.start = 0;
        this.order = 0;
        this.declared = zeros(count);
        this.whole = zeros(count);
        this.refilled = zeros(count);
        this.writesThrough = zeros(count);
        this.handoffs = createList<StatementRef>();
        this.calls = createList<ExpressionRef>();
        this.moves = new Uint32Vector(0xffff_ffff);
        this.movedFields = new Uint32Vector(0xffff_ffff);
        this.paths = createList<ExpressionRef>();
        this.writes = new Uint32Vector(0xffff_ffff);
        this.assemblies = new Uint32Vector(0xffff_ffff);
        this.transfers = new Uint32Vector(0xffff_ffff);
        this.zeros = new Uint32Vector(0xffff_ffff);
        this.sites = new Uint32Vector(0xffff_ffff);
        this.loops = new Uint32Vector(0xffff_ffff);
        this.jumps = new Uint32Vector(0xffff_ffff);
        this.changes = new Uint32Vector(0xffff_ffff);
        this.waits = 0;
        this.paused = new Uint32Vector(0xffff_ffff);
        this.saved = zeros(rowCount(body.bindings));
        this.retained = createList<StatementRef>();
        this.finalizers = createList<StatementRef>();
    }
    pauses(id: ExpressionRef | StatementRef): boolean {
        const position = is<ExpressionRef>(id) ? id.position : id.position;
        const side: uint32 = is<ExpressionRef>(id) ? 1 : 0;
        for (let i: uint32 = 0; i < this.paused.count(); i += 2) {
            if (this.paused.at(i) === position && this.paused.at(i + 1) === side) {
                return true;
            }
        }
        return false;
    }
    // Call behind the branches, with the number of waits in front of them.
    branched(this: mut<Order>, position: uint32, side: uint32, before: uint32): void {
        if (this.waits !== before) {
            this.paused.append(position);
            this.paused.append(side);
        }
    }
    continued(loop: StatementRef): boolean {
        for (let i: uint32 = 0; i < this.jumps.count(); i += 3) {
            if (this.jumps.at(i + 1) === loop.position && this.jumps.at(i + 2) !== 0) {
                return true;
            }
        }
        return false;
    }
    next(this: mut<Order>): uint32 {
        this.order += 1;
        return this.order;
    }
    declare(this: mut<Order>, id: BindingRef | null): void {
        if (id !== null) {
            const now = this.next();
            this.declared.replace(id.position, now);
        }
    }
    read(this: mut<Order>, id: BindingRef): void {
        const now = this.next();
        this.whole.replace(id.position, now);
        if (this.first === 0 && this.receiver !== null && this.receiver.position === id.position) {
            this.first = now;
        }
    }
    // Statements inside others come first, so the outermost one of the root sequence stays.
    passed(this: mut<Order>, id: StatementRef, from: uint32): void {
        if (this.first > from) {
            this.joint = id;
            this.start = from;
        }
    }
    // The statement before which the object of the constructor is whole, null if it has no whole use. No statement from
    // there on writes a field, or the object is never known to be whole.
    whenWhole(): StatementRef | null {
        const receiver = this.receiver;
        return receiver === null || this.refilled.at(receiver.position) > this.start ? null : this.joint;
    }
    change(this: mut<Order>, id: BindingRef): void {
        const now = this.next();
        this.changes.append(now);
        this.changes.append(id.position);
    }
    jump(this: mut<Order>, now: uint32, loop: StatementRef, again: uint32): void {
        this.jumps.append(now);
        this.jumps.append(loop.position);
        this.jumps.append(again);
    }
    loop(this: mut<Order>, id: StatementRef, from: uint32): void {
        const now = this.next();
        this.loops.append(id.position);
        this.loops.append(from);
        this.loops.append(now);
    }
}

export function orderOf(body: SelectedBody): Order {
    let walk = new Order(body);
    visit(body, walk, body.root);
    return move(walk);
}

// The row of a loop that contains this place, or null.
function loopAt(order: Order, statement: uint32): uint32 | null {
    for (let i: uint32 = 0; i < order.loops.count(); i += 3) {
        if (order.loops.at(i) === statement) {
            return i;
        }
    }
    return null;
}

export function changedIn(order: Order, binding: uint32, from: uint32, to: uint32): boolean {
    for (let i: uint32 = 0; i < order.changes.count(); i += 2) {
        const at = order.changes.at(i);
        if (order.changes.at(i + 1) === binding && from <= at && at <= to) {
            return true;
        }
    }
    return false;
}

export function markJumps(body: SelectedBody, order: Order, release: Uint32Vector, marks: mut<Uint32Vector>): void {
    for (let i: uint32 = 0; i < order.jumps.count(); i += 3) {
        const at = order.jumps.at(i);
        const target = loopAt(order, order.jumps.at(i + 1));
        if (target === null) {
            continue;
        }
        // The outermost loop between the jump and its target.
        const start = order.loops.at(target + 1);
        let from = at;
        let to = at;
        for (let j: uint32 = 0; j < order.loops.count(); j += 3) {
            const first = order.loops.at(j + 1);
            if (first > start && first < from && at < order.loops.at(j + 2)) {
                from = first;
                to = order.loops.at(j + 2);
            }
        }
        if (from === at) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const declared = order.declared.at(j);
            if (
                declared > start &&
                declared < from &&
                rowAt(body.bindings, j).mode.owned() &&
                (release.at(j) !== 0 || changedIn(order, j, from, to))
            ) {
                marks.replace(j, 1);
            }
        }
    }
}

function visit(body: SelectedBody, walk: mut<Order>, id: StatementRef): void {
    const row = body.statement(id);
    if (!row.reachable) {
        return;
    }
    const start = walk.next();
    const before = walk.moves.count();
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = row.kind;
    let own = before;
    if (is<Loop<Use>>(node)) {
        visitLoop(body, walk, id, node);
    } else if (is<Traversal<Use, Suspension, ItemDelivery>>(node)) {
        own = visitTraversal(body, walk, id, node);
    } else if (is<BreakLoop>(node)) {
        walk.jump(start, node.loop, 0);
    } else if (is<ContinueLoop>(node)) {
        walk.jump(start, node.loop, 1);
    } else {
        visitUses(body, walk, id, node);
        own = walk.moves.count();
        visitChildren(body, walk, node);
    }
    for (let i = before; i < walk.moves.count(); i += 1) {
        const owner = walk.moves.at(i);
        const field = walk.movedFields.at(i);
        let known = walk.declared.at(owner) >= start;
        for (let j = before; j < i && !known; j += 1) {
            known = walk.moves.at(j) === owner && walk.movedFields.at(j) === field;
        }
        if (!known) {
            walk.sites.append(id.position);
            walk.sites.append(owner);
            walk.sites.append(start);
            walk.sites.append(i < own && walk.whole.at(owner) < start ? 1 : 0);
            walk.sites.append(field);
            walk.sites.append(i);
        }
    }
}

function visitLoop(body: SelectedBody, walk: mut<Order>, id: StatementRef, node: Loop<Use>): void {
    if (node.initial !== null) {
        visit(body, walk, node.initial);
    }
    const from = walk.next();
    optional(body, walk, node.test);
    visit(body, walk, node.body);
    if (node.step !== null) {
        visit(body, walk, node.step);
    }
    walk.loop(id, from);
}

function visitTraversal(
    body: SelectedBody,
    walk: mut<Order>,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): uint32 {
    use(body, walk, node.source);
    if (body.canSuspend) {
        walk.waits += 1;
    }
    const own = walk.moves.count();
    const from = walk.next();
    const protocol: borrow<Protocol<Use>> = node.protocol;
    if (is<Cursor<Use>>(protocol)) {
        use(body, walk, protocol.advance);
    }
    walk.declare(node.item);
    visit(body, walk, node.body);
    optional(body, walk, node.close);
    walk.loop(id, from);
    return own;
}

function visitUses(
    body: SelectedBody,
    walk: mut<Order>,
    id: StatementRef,
    node: StatementKind<Use, Suspension, ItemDelivery>,
): void {
    if (is<Evaluate<Use>>(node)) {
        use(body, walk, node.value);
    } else if (is<Declare<Use>>(node)) {
        if (node.initial !== null && body.binding(node.binding).mode.owned()) {
            appendRow(walk.handoffs, id);
        }
        optional(body, walk, node.initial);
        walk.declare(node.binding);
    } else if (is<Destructure<Use>>(node)) {
        use(body, walk, node.source);
        if (node.source.mode.owned()) {
            appendRow(walk.handoffs, id);
        }
        if (node.source.mode.owned() && node.count === null) {
            walk.transfers.append(body.expression(node.source.expression).type.position);
        }
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part = rowAt(node.parts, i);
            optional(body, walk, part.selector);
            walk.declare(part.binding);
        }
    } else if (is<PatternCheck<Use>>(node)) {
        use(body, walk, node.limit);
    } else if (is<Store<Use>>(node)) {
        if (is<ConstructorBody>(body.form)) {
            appendRow(walk.retained, id);
        }
        if (node.value.mode.owned()) {
            appendRow(walk.handoffs, id);
        }
        written(body, walk, node.place);
        use(body, walk, node.place);
        use(body, walk, node.value);
    } else if (is<Update<Use>>(node)) {
        written(body, walk, node.place);
        use(body, walk, node.place);
        use(body, walk, node.right);
    } else if (is<Split<Use>>(node)) {
        use(body, walk, node.source);
        use(body, walk, node.at);
    } else if (is<Branch<Use>>(node)) {
        use(body, walk, node.test);
    } else if (is<Choose<Use>>(node)) {
        use(body, walk, node.subject);
        const before = walk.waits;
        for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
            const arm = rowAt(node.arms, i);
            all(body, walk, arm.keys);
            optional(body, walk, arm.guard);
        }
        walk.branched(id.position, 0, before);
    } else if (is<ReturnValue<Use>>(node)) {
        if (body.signature.result.mode.owned()) {
            appendRow(walk.handoffs, id);
        } else {
            appendRow(walk.retained, id);
        }
        optional(body, walk, node.value);
    } else if (is<ThrowValue<Use>>(node)) {
        use(body, walk, node.error);
    } else if (is<Offer<Use, Suspension>>(node)) {
        walk.waits += 1;
        use(body, walk, node.value);
    }
}

function visitChildren(body: SelectedBody, walk: mut<Order>, node: StatementKind<Use, Suspension, ItemDelivery>): void {
    if (is<Sequence>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
            const from = walk.order;
            const child = rowAt(node.children, i);
            visit(body, walk, child);
            walk.passed(child, from);
        }
    } else if (is<Branch<Use>>(node)) {
        visit(body, walk, node.yes);
        if (node.no !== null) {
            visit(body, walk, node.no);
        }
    } else if (is<Choose<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
            visit(body, walk, rowAt(node.arms, i).body);
        }
        if (node.miss !== null) {
            visit(body, walk, node.miss);
        }
    } else if (is<Protected>(node)) {
        visit(body, walk, node.body);
        const handler = node.handler;
        if (handler !== null) {
            walk.declare(handler.error);
            const before = walk.waits;
            visit(body, walk, handler.body);
            walk.branched(handler.body.position, 0, before);
        }
        if (node.finalizer !== null) {
            appendRow(walk.finalizers, node.finalizer);
            visit(body, walk, node.finalizer);
        }
    }
}

function written(body: SelectedBody, walk: mut<Order>, target: Use): void {
    // The place of a store is not read.
    const place: borrow<Location | null> = body.place(target);
    if (place !== null && is<BindingRef>(place.root)) {
        walk.change(place.root);
        walk.refilled.replace(place.root.position, walk.order);
        const form = body.form;
        const depth = rowCount(place.path);
        if (
            depth !== 0 &&
            !(depth === 1 && is<ConstructorBody>(form) && form.receiver.position === place.root.position)
        ) {
            walk.writesThrough.replace(place.root.position, 1);
        }
        let field: uint32 = 0xffff_ffff;
        if (rowCount(place.path) > 0) {
            const step = rowAt(place.path, 0);
            if (is<FieldPath>(step)) {
                field = step.index;
            }
        }
        walk.writes.append(place.root.position);
        walk.writes.append(field);
        walk.writes.append(walk.order);
    }
}

function optional(body: SelectedBody, walk: mut<Order>, input: Use | null): void {
    if (input !== null) {
        use(body, walk, input);
    }
}

function all(body: SelectedBody, walk: mut<Order>, inputs: List<Use>): void {
    for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
        use(body, walk, rowAt(inputs, i));
    }
}

function use(body: SelectedBody, walk: mut<Order>, input: Use): void {
    const row = body.expression(input.expression);
    if (!row.reachable) {
        return;
    }
    const saved = input.save;
    if (saved !== null) {
        walk.saved.replace(saved.position, 1);
    }
    const backing: borrow<Location | null> = input.wholeBacking;
    if (backing !== null && is<BindingRef>(backing.root)) {
        walk.saved.replace(backing.root.position, 1);
    }
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Read>(node)) {
        if (is<BindingRef>(node.root) && !is<SelectOnly>(input.access)) {
            walk.read(node.root);
            if (is<MoveValue>(input.access)) {
                walk.change(node.root);
            }
        }
        return;
    }
    const place: borrow<Location | null> = row.place;
    if (is<MoveValue>(input.access) && place !== null && is<BindingRef>(place.root)) {
        walk.change(place.root);
        fieldMove(walk, place, place.root.position, input.expression);
    }
    operands(body, walk, input.expression, node);
}

// A selected alternative consumes its union. Only fields can have intermediate record homes.
function fieldMove(walk: mut<Order>, place: Location, owner: uint32, expression: ExpressionRef): void {
    let depth = rowCount(place.path);
    if (depth > 0 && is<ArmPath>(rowAt(place.path, depth - 1))) {
        depth -= 1;
    }
    if (depth === 0) {
        return;
    }
    for (let i: uint32 = 0; i < depth; i += 1) {
        if (!is<FieldPath>(rowAt(place.path, i))) {
            return;
        }
    }
    for (let i: uint32 = 0; i < depth; i += 1) {
        const step = rowAt(place.path, i);
        if (is<FieldPath>(step)) {
            if (i === 0) {
                walk.moves.append(owner);
                walk.movedFields.append(step.index);
                appendRow(walk.paths, expression);
            }
            if (i + 1 < depth) {
                walk.transfers.append(step.type.position);
            }
        }
    }
}

function argument(body: SelectedBody, walk: mut<Order>, input: Use): void {
    if (input.mode.mutable() && body.expression(input.expression).reachable) {
        const place: borrow<Location | null> = body.place(input);
        if (place !== null && is<BindingRef>(place.root)) {
            walk.writesThrough.replace(place.root.position, 1);
        }
    }
    use(body, walk, input);
}

function operands(
    body: SelectedBody,
    walk: mut<Order>,
    id: ExpressionRef,
    node: ExpressionKind<Use, Invocation, Suspension>,
): void {
    if (is<Projection<Use>>(node)) {
        use(body, walk, node.base);
        if (is<Element<Use>>(node.part)) {
            if (is<Device>(body.domain)) {
                walk.zeros.append(body.expression(id).type.position);
            }
            use(body, walk, node.part.selector);
        }
    } else if (is<TypeTest<Use>>(node)) {
        use(body, walk, node.value);
    } else if (is<Cast<Use>>(node)) {
        use(body, walk, node.value);
    } else if (is<Negate<Use>>(node)) {
        use(body, walk, node.value);
    } else if (is<Scalar<Use>>(node)) {
        use(body, walk, node.left);
        if (node.right !== null) {
            use(body, walk, node.right);
        }
    } else if (is<Compare<Use>>(node)) {
        use(body, walk, node.left);
        use(body, walk, node.right);
    } else if (is<Prefix<Use>>(node)) {
        all(body, walk, node.effects);
        use(body, walk, node.result);
    } else if (is<Conditional<Use>>(node)) {
        use(body, walk, node.test);
        const before = walk.waits;
        use(body, walk, node.yes);
        use(body, walk, node.no);
        walk.branched(id.position, 1, before);
    } else if (is<ShortCircuit<Use>>(node)) {
        use(body, walk, node.left);
        const before = walk.waits;
        use(body, walk, node.right);
        walk.branched(id.position, 1, before);
    } else if (is<Coalesce<Use>>(node)) {
        use(body, walk, node.left);
        const before = walk.waits;
        use(body, walk, node.fallback);
        walk.branched(id.position, 1, before);
    } else if (is<Construct<Use>>(node)) {
        walk.assemblies.append(body.expression(id).type.position);
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part: borrow<ConstructionPart<Use>> = rowAt(node.parts, i);
            if (is<Initializer<Use>>(part)) {
                use(body, walk, part.value);
            } else if (is<AppendRange<Use>>(part)) {
                use(body, walk, part.source);
            } else {
                use(body, walk, part.source);
                const whole = body.binding(part.binding);
                if (whole.mode.owned() && rowCount(part.parts) !== 0) {
                    walk.transfers.append(whole.type.position);
                }
                for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                    use(body, walk, rowAt(part.fields, j).value);
                }
            }
        }
    } else if (is<Interpolate<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            use(body, walk, rowAt(node.parts, i));
        }
    } else if (is<FunctionValue<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
            use(body, walk, rowAt(node.captures, i));
        }
    } else if (is<Call<Use, Invocation>>(node)) {
        appendRow(walk.calls, id);
        optional(body, walk, node.callee);
        const receiver: borrow<Use | null> = node.receiver;
        if (receiver !== null) {
            argument(body, walk, receiver);
        }
        for (let i: uint32 = 0; i < rowCount(node.inputs); i += 1) {
            argument(body, walk, rowAt(node.inputs, i));
        }
    } else if (is<Start<Use>>(node)) {
        use(body, walk, node.task);
    } else if (is<Wait<Use, Suspension>>(node)) {
        walk.waits += 1;
        use(body, walk, node.task);
    }
}
