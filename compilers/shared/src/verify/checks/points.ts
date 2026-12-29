import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { expressionInputs } from "../../core/bodies/children.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import type { Constant } from "../../core/storage/constant.js";
import { Unpack, UnpackList } from "../../core/operations/parts.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { ArmStep, type Place, type PlaceId, TargetStep } from "../../core/storage/place.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import {
    AppendRange,
    Call as InvokeValue,
    Cast,
    Scalar,
    Coalesce,
    Conditional,
    Construct,
    Element,
    type ExpressionKind,
    Initializer,
    Prefix,
    Projection,
    Read,
    ShortCircuit,
    Start,
    TypeTest,
    Wait,
} from "../../core/bodies/expressions.js";
import { type Child, OpenQuotation, OpenScalar, type Pause, type Structure } from "../../core/bodies/links.js";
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
    Complete,
    Install,
    Observe,
    SelectPlace,
    Close,
    Deliver,
    ExpressionRef,
    Handoff,
    Invoke,
    Leave as LeavePhase,
    type Occurrence,
    type Phase,
    Point,
    ProofOnly,
    Resume,
    samePoint,
    type ScopeRef,
    StatementRef,
    Suspend,
    Test,
} from "../../core/bodies/structure.js";
import { PointUses } from "../../core/bodies/uses.js";
import type { Verified } from "../../core/bodies/verified.js";
import { BlockWalk, Cursor } from "../../core/bodies/walk.js";
import { ListAction, type ListMethod, MachineTarget, listInsert, listLen } from "../../core/operations/machine.js";
import { Call, openTarget, type Target } from "../../core/operations/call.js";
import {
    Arithmetic,
    below,
    Bound,
    Convert,
    Unary,
    Not,
    Test as Presence,
    through,
} from "../../core/operations/compute.js";
import {
    Advance,
    Await,
    Background,
    Choose as Choice,
    Leave,
    ReturnExit,
    ThrowExit,
    BreakExit,
    ContinueExit,
    Protect,
    Yield,
} from "../../core/operations/control.js";
import type { Operation } from "../../core/operations/operation.js";
import { InterfaceBuild } from "../../core/operations/build.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";

function statement(tree: Structure, id: StatementRef): boolean {
    return id.owner.serial === tree.owner.serial && id.position < rowCount(tree.statements);
}

function binding(tree: Structure, id: BindingRef): boolean {
    return id.owner.serial === tree.owner.serial && id.position < rowCount(tree.bindings);
}

function scope(tree: Structure, id: ScopeRef): boolean {
    return id.owner.serial === tree.owner.serial && id.position < rowCount(tree.scopes);
}

function phase(tree: Structure, point: Point): Phase | null {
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

function owns(tree: Structure, id: Occurrence, point: Point): boolean {
    const node = point.node;
    if (phase(tree, point) === null) {
        return false;
    }
    if (is<StatementRef>(node)) {
        return is<StatementRef>(id) && node.position === id.position;
    }
    return is<ExpressionRef>(id) && node.position === id.position;
}

function pause(tree: Structure, id: Occurrence, value: Pause): boolean {
    return (
        owns(tree, id, value.suspend) &&
        is<Suspend>(phase(tree, value.suspend)) &&
        owns(tree, id, value.resume) &&
        is<Resume>(phase(tree, value.resume)) &&
        owns(tree, id, value.close) &&
        is<Close>(phase(tree, value.close))
    );
}

function decision(tree: Structure, input: Child): boolean {
    const at = input.decision;
    return at !== null && owns(tree, input.expression, at) && is<Test>(phase(tree, at));
}

// The root is the only scope without a parent. Verify the bijection to
// proof scopes and slots separately from checking the declaration links.
function storage(code: Verified): boolean {
    const tree = code.body.structure();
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
        slots.replace(local.slot.position, 1);
        const declaration = local.declaration;
        if (declaration !== null && !statement(tree, declaration)) {
            return false;
        }
        if (!rowAt(tree.scopes, local.scope.position).proof.same(code.body.slot(local.slot).scope)) {
            return false;
        }
    }
    return true;
}

function construction(tree: Structure, id: ExpressionRef, value: Construct<Child>): boolean {
    if (!binding(tree, value.receiver) || !owns(tree, id, value.complete)) {
        return false;
    }
    let first: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(value.parts); i += 1) {
        const part = rowAt(value.parts, i);
        if (is<Initializer<Child>>(part)) {
            if (!owns(tree, id, part.install) || part.install.phase < first) {
                return false;
            }
            first = part.install.phase + 1;
        } else if (is<AppendRange<Child>>(part)) {
            if (!owns(tree, id, part.install) || part.install.phase < first) {
                return false;
            }
            first = part.install.phase + 1;
        } else {
            if (!binding(tree, part.binding)) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                if (!owns(tree, id, field.install) || field.install.phase < first) {
                    return false;
                }
                first = field.install.phase + 1;
            }
        }
    }
    return value.complete.phase >= first;
}

function invocation(code: Verified, call: InvokeValue<Child, Target>, points: PointUses): boolean {
    if (openTarget(call.target) !== null) {
        return false;
    }
    if (listOperation(call.target, listInsert)) {
        return (
            call.bounds !== null &&
            points.count(call.invoke) === 1 &&
            is<Call>(code.body.row(points.operation(call.invoke, 0)).operation)
        );
    }
    return call.bounds === null && points.count(call.invoke) !== 0;
}

function start(code: Verified, points: PointUses, id: ExpressionRef, kind: Start<Child>): boolean {
    const tree = code.body.structure();
    const at = kind.task.take;
    if (!owns(tree, id, at) || !is<Handoff>(phase(tree, at))) {
        return false;
    }
    const child = kind.task.expression;
    if (
        !kind.background ||
        !kind.task.mode.owned() ||
        points.count(at) !== 1 ||
        child.owner.serial !== tree.owner.serial ||
        child.position >= rowCount(tree.expressions)
    ) {
        return false;
    }
    const call: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
        tree.expressions,
        child.position,
    ).kind;
    if (!is<InvokeValue<Child, Target>>(call) || !owns(tree, child, call.invoke) || points.count(call.invoke) !== 1) {
        return false;
    }
    const invoke = code.body.row(points.operation(call.invoke, 0)).operation;
    const handoff = code.body.row(points.operation(at, 0)).operation;
    if (!is<Call>(invoke) || !is<Background>(handoff)) {
        return false;
    }
    const result = invoke.result;
    return result !== null && result.same(handoff.value);
}

// The test belongs to the left operand. Its present block alone may
// transfer the payload on behalf of the enclosing coalescence.
function presentAcquisition(code: Verified, points: PointUses, id: ExpressionRef, value: Coalesce<Child>): boolean {
    const tree = code.body.structure();
    const test = value.left.decision;
    if (test === null || !decision(tree, value.left)) {
        return false;
    }
    const at = value.acquire;
    if (at !== null && (!owns(tree, id, at) || !is<Acquire>(phase(tree, at)) || points.count(at) !== 1)) {
        return false;
    }
    let matched = false;
    for (let i: uint32 = 0; i < points.count(test); i += 1) {
        const choice = code.body.row(points.operation(test, i)).operation;
        if (!is<Choice>(choice)) {
            continue;
        }
        for (let j: uint32 = 0; j < choice.yes.count; j += 1) {
            const op = code.body.operation(choice.yes, j);
            const point = tree.link(op).point;
            if (!owns(tree, id, point) || !is<Acquire>(phase(tree, point))) {
                continue;
            }
            if (
                matched ||
                at === null ||
                point.phase !== at.phase ||
                !is<Move | Borrow | Copy>(code.body.row(op).operation)
            ) {
                return false;
            }
            matched = true;
        }
    }
    return matched === (at !== null);
}

function expressions(code: Verified, points: PointUses): boolean {
    const tree = code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const id = new ExpressionRef(tree.owner, i);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            tree.expressions,
            i,
        ).kind;
        if (is<OpenScalar>(kind) || is<OpenQuotation>(kind)) {
            return false;
        }
        if (is<Read>(kind)) {
            const root = kind.root;
            if (is<BindingRef>(root) && !binding(tree, root)) {
                return false;
            }
        } else if (is<Projection<Child>>(kind)) {
            if (
                is<Element<Child>>(kind.part) &&
                (!owns(tree, id, kind.part.bounds) || !strictIndex(code, points, kind.part.bounds))
            ) {
                return false;
            }
        } else if (is<Scalar<Child>>(kind)) {
            const at = kind.compute;
            const right = kind.right;
            const take = right === null ? kind.left.take : right.take;
            if (!owns(tree, id, at) || points.count(at) !== 1) {
                return false;
            }
            if (
                !samePoint(take, at) &&
                (right === null ||
                    !samePoint(take, kind.left.take) ||
                    !owns(tree, id, take) ||
                    !is<Complete>(phase(tree, take)) ||
                    !is<Complete>(phase(tree, at)) ||
                    take.phase >= at.phase ||
                    points.count(take) !== 0)
            ) {
                return false;
            }
            const op = code.body.row(points.operation(at, 0)).operation;
            if (right === null ? !is<Unary>(op) : !is<Arithmetic>(op)) {
                return false;
            }
        } else if (is<Cast<Child>>(kind) && (kind.numeric !== null || kind.delivery !== null)) {
            const at = kind.value.take;
            if (!owns(tree, id, at) || points.count(at) !== 1) {
                return false;
            }
            const op = code.body.row(points.operation(at, 0)).operation;
            if (kind.numeric !== null ? !is<Convert>(op) : !is<InterfaceBuild>(op)) {
                return false;
            }
        } else if (is<TypeTest<Child>>(kind)) {
            const at = kind.value.take;
            if (is<Acquire>(phase(tree, at))) {
                if (!owns(tree, id, at) || points.count(at) !== 1) {
                    return false;
                }
                const write = code.body.row(points.operation(at, 0)).operation;
                if (!is<Write>(write) || wholeSlot(code.body, write.place) === null) {
                    return false;
                }
            }
        } else if (is<Prefix<Child>>(kind)) {
            if (rowCount(kind.effects) === 0) {
                const end = kind.result.take;
                if (!owns(tree, id, end) || !is<Complete>(phase(tree, end)) || kind.result.decision !== null) {
                    return false;
                }
            }
        } else if (is<Conditional<Child>>(kind)) {
            if (!decision(tree, kind.test)) {
                return false;
            }
        } else if (is<ShortCircuit<Child>>(kind)) {
            if (!decision(tree, kind.left)) {
                return false;
            }
        } else if (is<Coalesce<Child>>(kind)) {
            if (!presentAcquisition(code, points, id, kind)) {
                return false;
            }
        } else if (is<Construct<Child>>(kind)) {
            if (!construction(tree, id, kind)) {
                return false;
            }
        } else if (is<InvokeValue<Child, Target>>(kind)) {
            if (!invocation(code, kind, points)) {
                return false;
            }
        } else if (is<Start<Child>>(kind)) {
            if (!start(code, points, id, kind)) {
                return false;
            }
        } else if (is<Wait<Child, Pause>>(kind) && !pause(tree, id, kind.waiting)) {
            return false;
        }
    }
    return true;
}

// Entering, leaving and skipping a statement have different roles. An exit
// to an already named arm or active loop does not add a second parent.
class Statements {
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
                !kind.leavesFinalizer &&
                !kind.offers.body &&
                !kind.offers.handler &&
                !kind.offers.finalizer &&
                this.child(id, kind.body, 0) &&
                (last === null || this.child(id, last, 2)) &&
                phase(tree, kind.after) !== null
            );
        } else if (is<BreakLoop>(kind)) {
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

function previousOperand(code: Verified, points: PointUses, store: Store<Child>): boolean {
    const previous = store.previous;
    if (previous === null) {
        return true;
    }
    const tree = code.body.structure();
    const old = previous.old;
    if (points.count(old) !== 1 || points.count(store.install) > 1) {
        return false;
    }
    const observed = code.body.row(points.operation(old, 0)).operation;
    let place: PlaceId;
    let result: SlotId;
    if (is<Copy>(observed) && is<Observe>(phase(tree, old))) {
        place = observed.place;
        result = observed.result;
    } else if (is<Borrow>(observed) && is<Acquire>(phase(tree, old))) {
        place = observed.place;
        result = observed.result;
    } else {
        return false;
    }
    if (points.count(store.install) === 1) {
        const write = code.body.row(points.operation(store.install, 0)).operation;
        if (!is<Write>(write) || !write.place.same(place)) {
            return false;
        }
    }
    const inputs = expressionInputs(rowAt(tree.expressions, store.value.expression.position));
    if (rowCount(inputs) === 0) {
        return false;
    }
    const read = rowAt(tree.expressions, rowAt(inputs, 0).expression.position);
    const slot = rowAt(tree.bindings, previous.saved.position).slot;
    if (!is<Read>(read.kind) || !is<BindingRef>(read.kind.root) || !acquired(tree, read.kind.root, slot)) {
        return false;
    }
    if (slot.same(result)) {
        return true;
    }
    // The operator may take its implicit copy through a read loan.
    const at = new Point(old.node, old.phase + 1);
    if (!is<Copy>(observed) || !is<ProofOnly>(phase(tree, at)) || points.count(at) !== 1) {
        return false;
    }
    const loan = code.body.row(points.operation(at, 0)).operation;
    if (!is<Borrow>(loan) || !loan.access.read() || !loan.result.same(slot)) {
        return false;
    }
    const source = wholeSlot(code.body, loan.place);
    return source !== null && source.same(observed.result);
}

function replacement(code: Verified, points: PointUses, store: Store<Child>, writing: mut<Uint32Vector>): boolean {
    const condition = store.condition;
    if (condition === null) {
        return true;
    }
    if (
        points.count(condition.old) !== 1 ||
        points.count(condition.decision) !== 1 ||
        points.count(store.install) > 1
    ) {
        return false;
    }
    const observed = code.body.row(points.operation(condition.old, 0)).operation;
    const decision = points.operation(condition.decision, 0);
    const branch = code.body.row(decision).operation;
    if (!is<Choice>(branch)) {
        return false;
    }
    let place: PlaceId;
    let result: SlotId;
    if (is<Presence>(observed) && condition.presence) {
        place = observed.place;
        result = observed.result;
    } else if (is<Copy>(observed) && !condition.presence) {
        place = observed.place;
        result = observed.result;
    } else {
        return false;
    }
    const test = branch.test;
    if (is<Id<Place>>(test)) {
        const value = wholeSlot(code.body, test);
        if (value === null) {
            return false;
        }
        if (!value.same(result)) {
            if (!condition.presence || condition.old.phase + 2 !== condition.decision.phase) {
                return false;
            }
            const at = new Point(condition.old.node, condition.old.phase + 1);
            if (points.count(at) !== 1 || !is<Observe>(phase(code.body.structure(), at))) {
                return false;
            }
            const not = code.body.row(points.operation(at, 0)).operation;
            if (!is<Not>(not) || !not.result.same(value) || !is<Id<Place>>(not.operand)) {
                return false;
            }
            const input = wholeSlot(code.body, not.operand);
            if (input === null || !input.same(result)) {
                return false;
            }
        }
    }
    const retained = condition.when ? branch.no : branch.yes;
    if (retained.count !== 0) {
        return false;
    }
    const written = condition.when ? branch.yes : branch.no;
    for (let i: uint32 = 0; i < written.count; i += 1) {
        const id = code.body.operation(written, i);
        writing.replace(id.position, decision.position + 1);
    }
    // ordered propagates the arm through nested scopes before checking
    // the installation and the right child at their actual positions.
    if (points.count(store.install) === 0) {
        if (written.count === 0) {
            return false;
        }
        const last = code.body.operation(written, written.count - 1);
        return code.reached(last) && !code.completes(last);
    }
    const write = code.body.row(points.operation(store.install, 0)).operation;
    return is<Write>(write) && place.same(write.place);
}

function acquired(tree: Structure, target: BindingRef | null, slot: SlotId | null): boolean {
    if (target === null || slot === null) {
        return target === null && slot === null;
    }
    return binding(tree, target) && rowAt(tree.bindings, target.position).slot.same(slot);
}

// Match by the count and the source position. Statement numbering is
// independent of the order in which an instance visits its children.
class Deliveries {
    private checks: PairIndex;
    private matched: PairIndex;
    remaining: uint32;

    constructor() {
        this.checks = new PairIndex();
        this.matched = new PairIndex();
        this.remaining = 0;
    }

    add(this: mut<Deliveries>, code: Verified, points: PointUses, check: PatternCheck<Child>, index: uint32): boolean {
        const delivery = check.delivery;
        if (delivery === null) {
            return true;
        }
        const tree = code.body.structure();
        const row = rowAt(tree.expressions, check.limit.expression.position);
        if (
            !is<Read>(row.kind) ||
            !is<BindingRef>(row.kind.root) ||
            points.count(check.check) !== 1 ||
            points.count(delivery.acquire) !== 1
        ) {
            return false;
        }
        const bound = code.body.row(points.operation(check.check, 0)).operation;
        if (!is<Bound>(bound) || !is<Id<Place>>(bound.length)) {
            return false;
        }
        const count = wholeSlot(code.body, bound.length);
        if (count === null || !acquired(tree, row.kind.root, count)) {
            return false;
        }
        const take = code.body.row(points.operation(delivery.acquire, 0)).operation;
        if (!is<Move>(take) || !acquired(tree, delivery.binding, take.result)) {
            return false;
        }
        const place = code.body.place(take.place);
        const root = place.root;
        if (!is<Id<Slot>>(root) || !acquired(tree, delivery.staged, root) || place.steps.count > 1) {
            return false;
        }
        if (place.steps.count === 1) {
            const arm = code.body.step(code.body.at(place.steps, 0));
            if (!is<ArmStep>(arm) || !arm.type.same(code.body.slot(take.result).type)) {
                return false;
            }
        }
        this.remaining += 1;
        return this.checks.insert(count.position, check.index, index) === null;
    }

    accepts(
        this: mut<Deliveries>,
        tree: Structure,
        count: SlotId | null,
        position: uint32,
        part: BindingRef,
        slot: SlotId,
        statement: uint32,
    ): boolean {
        if (!acquired(tree, part, slot)) {
            return false;
        }
        if (count === null) {
            return true;
        }
        const at = this.checks.lookup(count.position, position);
        if (at === null) {
            return true;
        }
        if (this.matched.insert(count.position, position, at) !== null) {
            return false;
        }
        const row = rowAt(tree.statements, at);
        if (!is<PatternCheck<Child>>(row.kind)) {
            return false;
        }
        const delivery = row.kind.delivery;
        if (
            delivery === null ||
            delivery.staged.position !== part.position ||
            delivery.binding.position === part.position
        ) {
            return false;
        }
        const declaration = rowAt(tree.bindings, delivery.binding.position).declaration;
        this.remaining -= 1;
        return (
            declaration !== null && declaration.owner.serial === tree.owner.serial && declaration.position === statement
        );
    }
}

function pattern(
    code: Verified,
    points: PointUses,
    kind: Destructure<Child>,
    deliveries: mut<Deliveries>,
    statement: uint32,
): boolean {
    const tree = code.body.structure();
    const take = kind.source.take;
    if (points.count(take) !== 1) {
        return false;
    }
    const op = code.body.row(points.operation(take, 0)).operation;
    if (is<Unpack>(op)) {
        if (kind.count !== null || kind.skipped !== null || rowCount(kind.parts) !== op.parts.count) {
            return false;
        }
        for (let i: uint32 = 0; i < op.parts.count; i += 1) {
            const part = rowAt(kind.parts, i);
            const field = part.field;
            if (
                part.rest ||
                field === null ||
                field !== i ||
                !acquired(tree, part.binding, code.body.at(op.parts, i))
            ) {
                return false;
            }
        }
        return true;
    }
    if (
        !is<UnpackList>(op) ||
        !acquired(tree, kind.count, op.count) ||
        !acquired(tree, kind.skipped, op.others.skipped)
    ) {
        return false;
    }
    const tail = op.others.tail;
    let width = op.width;
    if (tail !== null) {
        width += 1;
    }
    if (rowCount(kind.parts) !== width) {
        return false;
    }
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < op.width; i += 1) {
        const part = rowAt(kind.parts, i);
        const field = part.field;
        if (part.rest || field === null || field !== i) {
            return false;
        }
        if (part.binding !== null) {
            if (next >= op.named.count) {
                return false;
            }
            const element = code.body.element(code.body.at(op.named, next));
            if (
                element.position !== i ||
                !deliveries.accepts(tree, op.count, i, part.binding, element.slot, statement)
            ) {
                return false;
            }
            next += 1;
        }
    }
    if (tail !== null) {
        const rest = rowAt(kind.parts, op.width);
        if (!rest.rest || rest.field !== null || !acquired(tree, rest.binding, tail)) {
            return false;
        }
    }
    return next === op.named.count;
}

// The statement order walk already visits a containing block before its arms.
// Mark the writing block once and carry that identity through nested choices.
// A cursor is initialized by the iterator call, then borrowed on each
// request. Neither the iterable backing nor the current item is that cursor.
function cursorStorage(code: Verified, points: PointUses, source: Child, advance: Child): boolean {
    const tree = code.body.structure();
    const make = rowAt(tree.expressions, source.expression.position);
    const step = rowAt(tree.expressions, advance.expression.position);
    if (
        !is<InvokeValue<Child, Target>>(make.kind) ||
        !is<InvokeValue<Child, Target>>(step.kind) ||
        !is<Acquire>(phase(tree, source.take)) ||
        points.count(source.take) !== 1 ||
        points.count(make.kind.invoke) !== 1
    ) {
        return false;
    }
    const created = code.body.row(points.operation(make.kind.invoke, 0)).operation;
    const write = code.body.row(points.operation(source.take, 0)).operation;
    const receiver = step.kind.receiver;
    if (
        !is<Call>(created) ||
        !is<Write>(write) ||
        !is<Id<Slot>>(write.value) ||
        receiver === null ||
        !receiver.mode.mutable()
    ) {
        return false;
    }
    const result = created.result;
    const destination = wholeSlot(code.body, write.place);
    const location = points.place(receiver.expression);
    const read = rowAt(tree.expressions, receiver.expression.position);
    if (
        result === null ||
        !write.value.same(result) ||
        destination === null ||
        location === null ||
        !is<Read>(read.kind) ||
        !is<BindingRef>(read.kind.root)
    ) {
        return false;
    }
    const root = wholeSlot(code.body, location);
    return root !== null && root.same(destination) && acquired(tree, read.kind.root, destination);
}

function checks(code: Verified, points: PointUses, writing: mut<Uint32Vector>): boolean {
    const tree = code.body.structure();
    let deliveries = new Deliveries();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const row = rowAt(tree.statements, i);
        if (is<PatternCheck<Child>>(row.kind) && !deliveries.add(code, points, row.kind, i)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
        if (is<PatternCheck<Child>>(kind)) {
            if (points.count(kind.check) !== 1) {
                return false;
            }
            const op = code.body.row(points.operation(kind.check, 0)).operation;
            if (!is<Bound>(op) || !op.comparison.same(below) || !is<Id<Constant>>(op.index)) {
                return false;
            }
        } else if (is<Update<Child>>(kind)) {
            if (points.count(kind.old) !== 1) {
                return false;
            }
            const copy = code.body.row(points.operation(kind.old, 0)).operation;
            if (!is<Copy>(copy) || !acquired(tree, kind.saved, copy.result)) {
                return false;
            }
        } else if (is<Traversal<Child, Pause, Point>>(kind) && is<IteratorCalls<Child>>(kind.protocol)) {
            const advance = kind.protocol.advance;
            const test = advance.decision;
            if (test === null || points.count(test) !== 1 || !cursorStorage(code, points, kind.source, advance)) {
                return false;
            }
            const choice = code.body.row(points.operation(test, 0)).operation;
            if (!is<Choice>(choice) || choice.yes.count !== 1 || points.count(kind.exhausted) !== 1) {
                return false;
            }
            if (!code.body.operation(choice.yes, 0).same(points.operation(kind.exhausted, 0))) {
                return false;
            }
        } else if (is<Destructure<Child>>(kind) && !pattern(code, points, kind, deliveries, i)) {
            return false;
        } else if (
            is<Store<Child>>(kind) &&
            (!previousOperand(code, points, kind) || !replacement(code, points, kind, writing))
        ) {
            return false;
        }
    }
    return deliveries.remaining === 0;
}

function listOperation(target: Target, method: ListMethod): boolean {
    return is<MachineTarget>(target) && is<ListAction>(target.operation) && method.same(target.operation.action);
}

function strictIndex(code: Verified, points: PointUses, check: Point): boolean {
    if (points.count(check) === 0) {
        return true;
    }
    const op = code.body.row(points.operation(check, 0)).operation;
    return (
        points.count(check) === 1 &&
        is<Check>(phase(code.body.structure(), check)) &&
        is<Bound>(op) &&
        op.comparison.same(below)
    );
}

function suppliesLength(code: Verified, call: Call, bound: Bound): boolean {
    const result = call.result;
    if (
        result === null ||
        !is<Id<Place>>(bound.length) ||
        call.inputs.count !== 1 ||
        !listOperation(call.target, listLen)
    ) {
        return false;
    }
    const slot = wholeSlot(code.body, bound.length);
    return slot !== null && slot.same(result);
}

function indexedLength(code: Verified, points: PointUses, at: Point, call: Call, check: Point): boolean {
    if (at.phase >= check.phase || points.count(at) !== 1 || points.count(check) !== 1) {
        return false;
    }
    const bound = code.body.row(points.operation(check, 0)).operation;
    return is<Bound>(bound) && suppliesLength(code, call, bound);
}

function savedIndex(code: Verified, call: Call, bound: Bound): boolean {
    const value = code.body.taken(code.body.at(call.inputs, 1));
    const index = bound.index;
    if (is<Id<Constant>>(value)) {
        return is<Id<Constant>>(index) && value.same(index);
    }
    if (!is<Id<Place>>(index)) {
        return false;
    }
    const slot = wholeSlot(code.body, index);
    return slot !== null && slot.same(value);
}

function sameReceiver(code: Verified, call: Call, read: Borrow, length: Call): boolean {
    const list = code.body.taken(code.body.at(call.inputs, 0));
    const loan = code.body.taken(code.body.at(length.inputs, 0));
    const place = code.body.place(read.place);
    const target = call.target;
    const counter = length.target;
    if (
        !is<MachineTarget>(target) ||
        !is<MachineTarget>(counter) ||
        !counter.type.same(target.type) ||
        !read.view.same(target.type) ||
        !read.access.read() ||
        !is<Id<Slot>>(loan) ||
        !read.result.same(loan) ||
        !is<Id<Slot>>(list) ||
        !code.body.slot(list).content.mutable() ||
        !is<Id<Slot>>(place.root) ||
        !place.root.same(list) ||
        place.steps.count !== 1
    ) {
        return false;
    }
    const step = code.body.step(code.body.at(place.steps, 0));
    return is<TargetStep>(step) && step.type.same(target.type) && place.type.same(target.type);
}

// The private read, length and bound belong to the insertion itself. Check
// the proof block as well as the links. Relabelling a reordered check must
// not make it precede the call that takes the element.
function insertion(
    code: Verified,
    points: PointUses,
    kind: InvokeValue<Child, Target>,
    call: Call,
    cursor: Cursor,
): boolean {
    const typed = kind.target;
    const actual = call.target;
    const handoff = kind.handoff;
    if (
        !is<MachineTarget>(typed) ||
        !is<MachineTarget>(actual) ||
        !listOperation(actual, listInsert) ||
        !typed.type.same(actual.type) ||
        kind.receiver !== null ||
        kind.callee !== null ||
        rowCount(kind.inputs) !== 3 ||
        call.inputs.count !== 3 ||
        handoff.phase < 3 ||
        cursor.position < 3
    ) {
        return false;
    }
    const tree = code.body.structure();
    const acquire = new Point(handoff.node, handoff.phase - 3);
    const invoke = new Point(handoff.node, handoff.phase - 2);
    const check = kind.bounds;
    if (
        check === null ||
        !owns(tree, handoff.node, check) ||
        check.phase + 1 !== handoff.phase ||
        !is<ProofOnly>(phase(tree, acquire)) ||
        !is<Invoke>(phase(tree, invoke)) ||
        !is<Check>(phase(tree, check)) ||
        points.count(acquire) !== 1 ||
        points.count(invoke) !== 1 ||
        points.count(check) !== 1 ||
        !points.operation(acquire, 0).same(code.body.operation(cursor.block, cursor.position - 3)) ||
        !points.operation(invoke, 0).same(code.body.operation(cursor.block, cursor.position - 2)) ||
        !points.operation(check, 0).same(code.body.operation(cursor.block, cursor.position - 1))
    ) {
        return false;
    }
    const read = code.body.row(points.operation(acquire, 0)).operation;
    const length = code.body.row(points.operation(invoke, 0)).operation;
    const bound = code.body.row(points.operation(check, 0)).operation;
    return (
        is<Borrow>(read) &&
        is<Call>(length) &&
        is<Bound>(bound) &&
        bound.comparison.same(through) &&
        bound.fails &&
        !bound.acknowledged &&
        suppliesLength(code, length, bound) &&
        savedIndex(code, call, bound) &&
        sameReceiver(code, call, read, length)
    );
}

function checkedPhase(code: Verified, points: PointUses, at: Point, op: Operation, cursor: Cursor): boolean {
    const tree = code.body.structure();
    const step = phase(tree, at);
    if (step === null) {
        return false;
    }
    if (is<StatementRef>(at.node)) {
        const row = rowAt(tree.statements, at.node.position);
        const kind: borrow<StatementKind<Child, Pause, Point>> = row.kind;
        if (is<ReturnValue<Child>>(kind)) {
            const save = kind.install;
            if (is<Write>(op) && is<Install>(step)) {
                const value = kind.value;
                const convert = value === null ? null : value.convert;
                return (save !== null && samePoint(save, at)) || (convert !== null && samePoint(convert, at));
            }
            if (is<Leave>(op)) {
                const exit = op.exit;
                if (!samePoint(kind.leave, at) || !is<ReturnExit>(exit)) {
                    return false;
                }
                if (save !== null) {
                    if (!owns(tree, at.node, save) || points.count(save) !== 1) {
                        return false;
                    }
                    const write = code.body.row(points.operation(save, 0)).operation;
                    const slot = is<Write>(write) ? wholeSlot(code.body, write.place) : null;
                    return slot !== null && exit.value !== null && slot.same(exit.value);
                }
                return true;
            }
        } else if (is<Leave>(op)) {
            if (is<ThrowValue<Child>>(kind)) {
                return is<ThrowExit>(op.exit) && samePoint(kind.leave, at);
            }
            if (is<BreakLoop>(kind)) {
                return is<BreakExit>(op.exit) && samePoint(kind.leave, at);
            }
            if (is<ContinueLoop>(kind)) {
                return is<ContinueExit>(op.exit) && samePoint(kind.leave, at);
            }
        }
    }
    if (is<Background>(op)) {
        const owner = at.node;
        if (!is<ExpressionRef>(owner)) {
            return false;
        }
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            tree.expressions,
            owner.position,
        ).kind;
        return is<Start<Child>>(kind) && kind.background && kind.task.take.phase === at.phase;
    }
    if (is<ProofOnly>(step)) {
        return !is<Call | Bound | Write | Choice | Advance | Await | Yield | Leave | Protect>(op);
    }
    if (is<Choice>(op)) {
        return is<Test>(step);
    }
    if (is<Call>(op)) {
        const owner = at.node;
        if (!is<ExpressionRef>(owner) || openTarget(op.target) !== null) {
            return false;
        }
        const row = rowAt(tree.expressions, owner.position);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
        if (is<Invoke>(step)) {
            if (is<Projection<Child>>(kind) && is<Element<Child>>(kind.part)) {
                return indexedLength(code, points, at, op, kind.part.bounds);
            }
            if (!is<InvokeValue<Child, Target>>(kind)) {
                return false;
            }
            if (!listOperation(kind.target, listInsert)) {
                return kind.invoke.phase === at.phase && !listOperation(op.target, listInsert);
            }
            if (kind.invoke.phase === at.phase) {
                return insertion(code, points, kind, op, cursor);
            }
            return at.phase + 2 === kind.handoff.phase && listOperation(op.target, listLen);
        }
        if (is<Install>(step) && is<Construct<Child>>(kind)) {
            for (let i: uint32 = 0; i < rowCount(kind.parts); i += 1) {
                const part = rowAt(kind.parts, i);
                if (is<AppendRange<Child>>(part) && part.install.phase === at.phase) {
                    return part.source.take.phase === at.phase;
                }
                if (is<Initializer<Child>>(part) && part.install.phase === at.phase) {
                    return part.value.take.phase === at.phase;
                }
            }
        }
        return false;
    }
    return true;
}

// For each proof block, record the last child of every sequence it has
// entered. Nested blocks have separate cursors. A loop back edge is not a
// second evaluation in the block. The verifier already checked its reentry.
function ordered(code: Verified, statements: Statements, points: PointUses): boolean {
    const tree = code.body.structure();
    let writing = zeros(code.body.operationCount());
    if (!checks(code, points, writing)) {
        return false;
    }
    let blocks = new BlockWalk(code.body);
    let visited = zeros(rowCount(tree.statements));
    let last = zeros(rowCount(tree.statements));
    let blockId: uint32 = 0;
    while (blocks.more()) {
        blockId += 1;
        const entry = blocks.next(code.body);
        const block = entry.block;
        const inherited: uint32 = entry.owner === 0 ? 0 : writing.at(entry.owner - 1);
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = code.body.operation(block, i);
            const link = tree.link(id);
            if (
                !checkedPhase(code, points, link.point, code.body.row(id).operation, new Cursor(block, i)) ||
                !points.operation(link.point, link.position).same(id)
            ) {
                return false;
            }
            if (inherited !== 0) {
                writing.replace(id.position, inherited);
            }
            let node = link.point.node;
            let operand: ExpressionRef | null = null;
            while (is<ExpressionRef>(node)) {
                operand = node;
                node = points.parent(node);
            }
            const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, node.position).kind;
            if (is<Store<Child>>(kind) && kind.condition !== null) {
                const decision = points.operation(kind.condition.decision, 0);
                const selected = writing.at(id.position) === decision.position + 1;
                if (operand !== null && selected !== (operand.position === kind.value.expression.position)) {
                    return false;
                }
                if (
                    operand === null &&
                    (link.point.phase === kind.replace.phase || link.point.phase === kind.install.phase) &&
                    !selected
                ) {
                    return false;
                }
            }
            while (node.position !== tree.root.position) {
                const parent = statements.parent(node);
                if (is<Sequence>(rowAt(tree.statements, parent.position).kind)) {
                    const next = statements.order(node);
                    if (visited.at(parent.position) === blockId && next < last.at(parent.position)) {
                        return false;
                    }
                    visited.replace(parent.position, blockId);
                    last.replace(parent.position, next);
                }
                node = parent;
            }
        }
    }
    return true;
}

export function validPoints(code: Verified): boolean {
    if (!storage(code)) {
        return false;
    }
    const points = new PointUses(code);
    if (!points.valid || !expressions(code, points)) {
        return false;
    }
    let statements = new Statements(code.body.structure());
    return statements.valid(code.body.structure()) && ordered(code, statements, points);
}
