import { Id } from "../../base/identity/id.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Copy } from "../../core/operations/transfer.js";
import { isLocal, isTemporary } from "../../core/storage/slot.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type Child, type Pause, type Structure } from "../../core/bodies/links.js";
import {
    Branch,
    BreakLoop,
    Choose,
    ContinueLoop,
    CloseBody,
    ReturnValue,
    ThrowValue,
    Cursor as IteratorCalls,
    Declare,
    Destructure,
    Elements,
    Loop,
    Offer,
    PatternCheck,
    Protected,
    type Protocol,
    Sequence,
    Split,
    type StatementKind,
    Store,
    Traversal,
    Update,
} from "../../core/bodies/statements.js";
import {
    Acquire,
    Activate,
    BindingRef,
    Check,
    Install,
    Observe,
    SelectPlace,
    Close,
    Deliver,
    ExpressionRef,
    Leave as LeavePhase,
    type Occurrence,
    type Phase,
    Point,
    Resume,
    samePoint,
    type ScopeRef,
    StatementRef,
    Suspend,
    Test,
} from "../../core/bodies/structure.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";

function statement(tree: Structure, id: StatementRef): boolean {
    return id.owner.serial === tree.owner.serial && id.position < rowCount(tree.statements);
}

export function binding(tree: Structure, id: BindingRef): boolean {
    return id.owner.serial === tree.owner.serial && id.position < rowCount(tree.bindings);
}

function scope(tree: Structure, id: ScopeRef): boolean {
    return id.owner.serial === tree.owner.serial && id.position < rowCount(tree.scopes);
}

export function phase(tree: Structure, point: Point): Phase | null {
    const node = point.node;
    if (is<StatementRef>(node)) {
        if (!statement(tree, node)) {
            return null;
        }
        const row = rowAt(tree.statements, node.position);
        return point.phase < rowCount(row.site.phases) ? rowAt(row.site.phases, point.phase) : null;
    }
    if (node.owner.serial !== tree.owner.serial || node.position >= rowCount(tree.expressions)) {
        return null;
    }
    const row = rowAt(tree.expressions, node.position);
    return point.phase < rowCount(row.site.phases) ? rowAt(row.site.phases, point.phase) : null;
}

export function owns(tree: Structure, id: Occurrence, point: Point): boolean {
    const node = point.node;
    if (phase(tree, point) === null) {
        return false;
    }
    if (is<StatementRef>(node)) {
        return is<StatementRef>(id) && node.position === id.position;
    }
    return is<ExpressionRef>(id) && node.position === id.position;
}

export function pause(tree: Structure, id: Occurrence, value: Pause): boolean {
    return (
        owns(tree, id, value.suspend) &&
        is<Suspend>(phase(tree, value.suspend)) &&
        owns(tree, id, value.resume) &&
        is<Resume>(phase(tree, value.resume)) &&
        owns(tree, id, value.close) &&
        is<Close>(phase(tree, value.close))
    );
}

export function decision(tree: Structure, input: Child): boolean {
    const at = input.decision;
    return at !== null && owns(tree, input.expression, at) && is<Test>(phase(tree, at));
}

// The root is the only scope without a parent. Verify the bijection to
// proof scopes and slots separately from checking the declaration links.
export function storage(code: Verified): boolean {
    const tree = code.body.structure();
    if (code.body.rows.owner.serial !== tree.owner.serial) {
        return false;
    }
    const count = rowCount(tree.scopes);
    if (count === 0 || count !== code.body.scopeCount() || rowCount(tree.bindings) > code.body.slotCount()) {
        return false;
    }
    let proof = zeros(count);
    let slots = zeros(rowCount(tree.bindings));
    let marks = zeros(count);
    let path = new Uint32Vector(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = rowAt(tree.scopes, i);
        if (
            !scope(tree, row.scope) ||
            row.scope.position !== i ||
            row.proof.position >= count ||
            proof.at(row.proof.position) !== 0
        ) {
            return false;
        }
        proof.replace(row.proof.position, 1);
        let cursor = i;
        while (marks.at(cursor) !== 2) {
            if (marks.at(cursor) === 1) {
                return false;
            }
            marks.replace(cursor, 1);
            path.append(cursor);
            const current = rowAt(tree.scopes, cursor);
            const parent = current.parent;
            if (parent === null) {
                if (current.proof.position !== 0) {
                    return false;
                }
                break;
            }
            if (!scope(tree, parent) || current.proof.position === 0) {
                return false;
            }
            cursor = parent.position;
        }
        while (path.count() !== 0) {
            marks.replace(path.pop(), 2);
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.bindings); i += 1) {
        const local = rowAt(tree.bindings, i);
        if (
            !binding(tree, local.binding) ||
            local.binding.position !== i ||
            !scope(tree, local.scope) ||
            local.slot.position >= slots.count() ||
            slots.at(local.slot.position) !== 0
        ) {
            return false;
        }
        slots.replace(local.slot.position, i + 1);
        const slot = code.body.slot(local.slot);
        const declaration = local.declaration;
        if (declaration !== null && (!statement(tree, declaration) || (!isLocal(slot) && !isTemporary(slot)))) {
            return false;
        }
        if (!rowAt(tree.scopes, local.scope.position).proof.same(code.body.slot(local.slot).scope)) {
            return false;
        }
    }
    return introductions(code, slots);
}

// A temporary used to stage a pattern is not the binding introduced by that part.
// Record the source of each delayed delivery before walking the declarations.
function introductions(code: Verified, slots: Uint32Vector): boolean {
    const tree = code.body.structure();
    let delivered = zeros(rowCount(tree.bindings));
    let claims = zeros(rowCount(tree.bindings));
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
        if (is<PatternCheck<Child>>(kind) && kind.delivery !== null) {
            const part = kind.delivery;
            if (
                !binding(tree, part.staged) ||
                !binding(tree, part.binding) ||
                delivered.at(part.staged.position) !== 0
            ) {
                return false;
            }
            delivered.replace(part.staged.position, part.binding.position + 1);
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
        if (is<Declare<Child>>(kind)) {
            if (!claim(tree, claims, kind.binding, i)) {
                return false;
            }
        } else if (is<Destructure<Child>>(kind)) {
            if (!claim(tree, claims, kind.count, i) || !claim(tree, claims, kind.skipped, i)) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(kind.parts); j += 1) {
                const part = rowAt(kind.parts, j).binding;
                if (part === null) {
                    continue;
                }
                if (!binding(tree, part)) {
                    return false;
                }
                const target = delivered.at(part.position);
                const local = target === 0 ? part : new BindingRef(tree.owner, target - 1);
                if (!claim(tree, claims, local, i)) {
                    return false;
                }
                delivered.replace(part.position, 0);
            }
        } else if (is<Split<Child>>(kind)) {
            if (!half(code, claims, kind.left, i) || !half(code, claims, kind.right, i)) {
                return false;
            }
        } else if (is<Traversal<Child, Pause, Point>>(kind)) {
            if (!claim(tree, claims, kind.item, i)) {
                return false;
            }
        } else if (is<Protected>(kind)) {
            if ((kind.finalizer === null) !== (kind.pending === null) || !claim(tree, claims, kind.pending, i)) {
                return false;
            }
            const handler = kind.handler;
            if (handler !== null && !claim(tree, claims, handler.error, handler.body.position)) {
                return false;
            }
        }
    }
    // Suspension copies of lent inputs belong to the root sequence.
    for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = code.body.row(id).operation;
        if (!is<Copy>(op) || op.result.position >= slots.count() || !isLocal(code.body.slot(op.result))) {
            continue;
        }
        const point = tree.link(id).point;
        if (
            is<StatementRef>(point.node) &&
            point.node.position === tree.root.position &&
            is<Observe>(phase(tree, point))
        ) {
            const local = new BindingRef(tree.owner, slots.at(op.result.position) - 1);
            if (!claim(tree, claims, local, tree.root.position)) {
                return false;
            }
        }
    }
    for (let i: uint32 = 0; i < claims.count(); i += 1) {
        const local = rowAt(tree.bindings, i);
        if (delivered.at(i) !== 0 || (local.declaration !== null) !== (claims.at(i) !== 0)) {
            return false;
        }
    }
    return true;
}

function claim(tree: Structure, claims: mut<Uint32Vector>, id: BindingRef | null, position: uint32): boolean {
    if (id === null) {
        return true;
    }
    if (!binding(tree, id) || claims.at(id.position) !== 0) {
        return false;
    }
    const declaration = rowAt(tree.bindings, id.position).declaration;
    if (declaration === null || declaration.position !== position) {
        return false;
    }
    claims.replace(id.position, 1);
    return true;
}

function half(code: Verified, claims: mut<Uint32Vector>, id: BindingRef, position: uint32): boolean {
    const tree = code.body.structure();
    if (!binding(tree, id)) {
        return false;
    }
    const local = rowAt(tree.bindings, id.position);
    return (local.declaration === null && isTemporary(code.body.slot(local.slot))) || claim(tree, claims, id, position);
}

// Entering, leaving and skipping a statement have different roles. An exit
// to an already named arm or active loop does not add a second parent.
export class Statements {
    private pending: Uint32Vector;
    private parents: Uint32Vector;
    private positions: Uint32Vector;

    constructor(tree: Structure) {
        this.pending = new Uint32Vector(rowCount(tree.statements));
        this.parents = zeros(rowCount(tree.statements));
        this.positions = zeros(rowCount(tree.statements));
    }

    private child(this: mut<Statements>, owner: StatementRef, id: StatementRef, position: uint32): boolean {
        if (
            id.owner.serial !== owner.owner.serial ||
            id.position >= this.parents.count() ||
            this.parents.at(id.position) !== 0
        ) {
            return false;
        }
        this.parents.replace(id.position, owner.position + 1);
        this.positions.replace(id.position, position);
        this.pending.append(id.position);
        return true;
    }

    private choose(this: mut<Statements>, tree: Structure, owner: StatementRef, kind: Choose<Child>): boolean {
        const miss = kind.miss;
        let linked = false;
        for (let i: uint32 = 0; i < rowCount(kind.arms); i += 1) {
            const arm = rowAt(kind.arms, i);
            if (!this.child(owner, arm.body, i)) {
                return false;
            }
            if (miss !== null && miss.position === arm.body.position) {
                linked = true;
            }
            for (let j: uint32 = 0; j < rowCount(arm.keys); j += 1) {
                if (!decision(tree, rowAt(arm.keys, j))) {
                    return false;
                }
            }
            const guard = arm.guard;
            if (guard !== null && !decision(tree, guard)) {
                return false;
            }
        }
        if (miss === null) {
            return true;
        }
        return statement(tree, miss) && (linked || this.child(owner, miss, rowCount(kind.arms)));
    }

    private enclosing(tree: Structure, owner: StatementRef, loop: StatementRef): boolean {
        if (!statement(tree, loop)) {
            return false;
        }
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, loop.position).kind;
        if (!is<Loop<Child> | Traversal<Child, Pause, Point>>(kind)) {
            return false;
        }
        let current = owner.position;
        while (current !== tree.root.position) {
            current = this.parents.at(current) - 1;
            if (current === loop.position) {
                return true;
            }
        }
        return false;
    }

    private traverse(
        this: mut<Statements>,
        tree: Structure,
        id: StatementRef,
        value: Traversal<Child, Pause, Point>,
    ): boolean {
        const protocol: borrow<Protocol<Child>> = value.protocol;
        if (is<Elements>(protocol) && protocol.index !== null && !binding(tree, protocol.index)) {
            return false;
        }
        if (is<IteratorCalls<Child>>(protocol)) {
            const input = protocol.advance;
            if (!samePoint(input.take, value.request) || !decision(tree, input)) {
                return false;
            }
        }
        const waiting = value.waiting;
        return (
            binding(tree, value.item) &&
            this.child(id, value.body, 0) &&
            owns(tree, id, value.request) &&
            owns(tree, id, value.deliver) &&
            is<Deliver>(phase(tree, value.deliver)) &&
            phase(tree, value.onContinue) !== null &&
            phase(tree, value.onBreak) !== null &&
            phase(tree, value.exhausted) !== null &&
            (waiting === null || pause(tree, id, waiting))
        );
    }

    private visit(this: mut<Statements>, tree: Structure, id: StatementRef): boolean {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, id.position).kind;
        if (is<Sequence>(kind)) {
            if (
                !scope(tree, kind.scope) ||
                !owns(tree, id, kind.enter) ||
                !owns(tree, id, kind.fallthrough) ||
                kind.enter.phase >= kind.fallthrough.phase
            ) {
                return false;
            }
            for (let i: uint32 = 0; i < rowCount(kind.children); i += 1) {
                if (!this.child(id, rowAt(kind.children, i), i)) {
                    return false;
                }
            }
        } else if (is<Declare<Child>>(kind)) {
            return binding(tree, kind.binding) && owns(tree, id, kind.complete);
        } else if (is<Destructure<Child>>(kind)) {
            if (!owns(tree, id, kind.complete)) {
                return false;
            }
            for (let i: uint32 = 0; i < rowCount(kind.parts); i += 1) {
                const part = rowAt(kind.parts, i);
                const local = part.binding;
                if ((local !== null && !binding(tree, local)) || !owns(tree, id, part.acquire)) {
                    return false;
                }
            }
        } else if (is<PatternCheck<Child>>(kind)) {
            const delivery = kind.delivery;
            if (
                delivery !== null &&
                (!binding(tree, delivery.staged) ||
                    !binding(tree, delivery.binding) ||
                    !owns(tree, id, delivery.acquire) ||
                    !is<Acquire>(phase(tree, delivery.acquire)) ||
                    delivery.acquire.phase <= kind.check.phase)
            ) {
                return false;
            }
            return (
                owns(tree, id, kind.check) &&
                is<Check>(phase(tree, kind.check)) &&
                owns(tree, id, kind.limit.take) &&
                kind.limit.take.phase === kind.check.phase
            );
        } else if (is<Store<Child>>(kind)) {
            return storePoints(tree, id, kind);
        } else if (is<Update<Child>>(kind)) {
            return (
                owns(tree, id, kind.old) &&
                owns(tree, id, kind.compute) &&
                owns(tree, id, kind.replace) &&
                owns(tree, id, kind.install) &&
                kind.old.phase < kind.compute.phase &&
                kind.compute.phase < kind.replace.phase &&
                kind.replace.phase < kind.install.phase
            );
        } else if (is<Split<Child>>(kind)) {
            return (
                binding(tree, kind.left) &&
                binding(tree, kind.right) &&
                owns(tree, id, kind.begin) &&
                owns(tree, id, kind.end)
            );
        } else if (is<Branch<Child>>(kind)) {
            const no = kind.no;
            return decision(tree, kind.test) && this.child(id, kind.yes, 0) && (no === null || this.child(id, no, 1));
        } else if (is<Choose<Child>>(kind)) {
            return this.choose(tree, id, kind);
        } else if (is<Loop<Child>>(kind)) {
            const initial = kind.initial;
            const test = kind.test;
            const step = kind.step;
            const exit = kind.exhausted;
            return (
                (initial === null || this.child(id, initial, 0)) &&
                (test === null
                    ? exit === null
                    : exit !== null &&
                      decision(tree, test) &&
                      owns(tree, id, exit) &&
                      is<LeavePhase>(phase(tree, exit)) &&
                      exit.phase !== kind.onBreak.phase) &&
                this.child(id, kind.body, 1) &&
                (step === null || this.child(id, step, 2)) &&
                phase(tree, kind.onContinue) !== null &&
                phase(tree, kind.onBreak) !== null
            );
        } else if (is<Traversal<Child, Pause, Point>>(kind)) {
            return this.traverse(tree, id, kind);
        } else if (is<Protected>(kind)) {
            const handler = kind.handler;
            const last = kind.finalizer;
            if (handler !== null) {
                const error = handler.error;
                if ((error !== null && !binding(tree, error)) || !this.child(id, handler.body, 1)) {
                    return false;
                }
            }
            return (
                !kind.offers.body &&
                !kind.offers.handler &&
                this.child(id, kind.body, 0) &&
                (last === null || this.child(id, last, 2)) &&
                phase(tree, kind.after) !== null
            );
        }
        return this.departure(tree, id, kind);
    }

    private departure(tree: Structure, id: StatementRef, kind: StatementKind<Child, Pause, Point>): boolean {
        if (is<BreakLoop>(kind)) {
            return (
                owns(tree, id, kind.leave) &&
                is<LeavePhase>(phase(tree, kind.leave)) &&
                this.enclosing(tree, id, kind.loop)
            );
        } else if (is<ContinueLoop>(kind)) {
            return (
                owns(tree, id, kind.leave) &&
                is<LeavePhase>(phase(tree, kind.leave)) &&
                this.enclosing(tree, id, kind.loop)
            );
        } else if (is<ReturnValue<Child>>(kind)) {
            const child = kind.value;
            const at = kind.install;
            return (
                owns(tree, id, kind.leave) &&
                is<LeavePhase>(phase(tree, kind.leave)) &&
                (child === null ? at === null : samePoint(child.take, kind.leave)) &&
                (at === null || (owns(tree, id, at) && is<Install>(phase(tree, at)) && at.phase < kind.leave.phase))
            );
        } else if (is<ThrowValue<Child>>(kind)) {
            return (
                owns(tree, id, kind.leave) &&
                is<LeavePhase>(phase(tree, kind.leave)) &&
                samePoint(kind.error.take, kind.leave)
            );
        } else if (is<CloseBody>(kind)) {
            return owns(tree, id, kind.leave) && is<LeavePhase>(phase(tree, kind.leave));
        } else if (is<Offer<Child, Pause>>(kind)) {
            return owns(tree, id, kind.transfer) && pause(tree, id, kind.waiting);
        }
        return true;
    }

    valid(this: mut<Statements>, tree: Structure): boolean {
        const root = tree.root;
        if (!statement(tree, root) || !is<Sequence>(rowAt(tree.statements, root.position).kind)) {
            return false;
        }
        this.parents.replace(root.position, root.position + 1);
        this.pending.append(root.position);
        let count: uint32 = 0;
        while (this.pending.count() !== 0) {
            const at = this.pending.pop();
            if (!this.visit(tree, new StatementRef(tree.owner, at))) {
                return false;
            }
            count += 1;
        }
        return count === rowCount(tree.statements);
    }

    parent(id: StatementRef): StatementRef {
        return new StatementRef(id.owner, this.parents.at(id.position) - 1);
    }

    order(id: StatementRef): uint32 {
        return this.positions.at(id.position);
    }
}

function storePoints(tree: Structure, id: StatementRef, store: Store<Child>): boolean {
    const select = store.place.take;
    const take = store.value.take;
    if (
        !owns(tree, id, select) ||
        !owns(tree, id, take) ||
        !owns(tree, id, store.replace) ||
        !owns(tree, id, store.install) ||
        !is<SelectPlace>(phase(tree, select)) ||
        !is<Activate>(phase(tree, store.replace)) ||
        !is<Install>(phase(tree, store.install)) ||
        take.phase !== store.replace.phase ||
        select.phase >= take.phase ||
        take.phase >= store.install.phase
    ) {
        return false;
    }
    const previous = store.previous;
    if (previous !== null) {
        const old = previous.old;
        return (
            store.condition === null &&
            binding(tree, previous.saved) &&
            (is<Observe>(phase(tree, old)) || is<Acquire>(phase(tree, old))) &&
            (owns(tree, id, old)
                ? select.phase < old.phase && old.phase < take.phase
                : owns(tree, store.value.expression, old))
        );
    }
    const condition = store.condition;
    return (
        condition === null ||
        (owns(tree, id, condition.old) &&
            owns(tree, id, condition.decision) &&
            is<Observe>(phase(tree, condition.old)) &&
            is<Test>(phase(tree, condition.decision)) &&
            select.phase < condition.old.phase &&
            condition.old.phase < condition.decision.phase &&
            condition.decision.phase < take.phase)
    );
}
