import { Id } from "../../base/identity/id.js";
import { Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Slot } from "../../core/storage/slot.js";
import { FieldStep, type Place, TargetStep } from "../../core/storage/place.js";
import { zeros } from "../../base/identity/uint32-vector.js";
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
import { type Child, OpenQuotation, OpenScalar, type Pause } from "../../core/bodies/links.js";
import {
    BreakLoop,
    ContinueLoop,
    Protected,
    ReturnValue,
    ThrowValue,
    Sequence,
    type StatementKind,
    Store,
} from "../../core/bodies/statements.js";
import {
    Acquire,
    BindingRef,
    Check,
    Complete,
    Enter,
    Install,
    ExpressionRef,
    Handoff,
    Invoke,
    Point,
    ProofOnly,
    samePoint,
    StatementRef,
    Test,
} from "../../core/bodies/structure.js";
import { PointUses } from "../../core/bodies/uses.js";
import type { Verified } from "../../core/bodies/verified.js";
import { BlockWalk, Cursor } from "../../core/bodies/walk.js";
import { ListAction, type ListMethod, MachineTarget, listInsert, listLen } from "../../core/operations/machine.js";
import { Call, openTarget, type Target } from "../../core/operations/call.js";
import { Arithmetic, below, Bound, Convert, Unary, through } from "../../core/operations/compute.js";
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
import { ArrayBuild, Complete as FinishRecord, InterfaceBuild } from "../../core/operations/build.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type borrow, is, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { binding, phase, owns, pause, decision, storage, Statements } from "./sites.js";
import { validDeliveries } from "./deliveries.js";

// A write has an ordinal within its assembly, even when the same field value
// occurs several times. An incomplete source can have no proof of assembly.
function fieldWrite(
    code: Verified,
    points: PointUses,
    receiver: Id<Slot>,
    field: Initializer<Child>,
    ordinal: uint32,
): boolean {
    const at = field.install;
    if (!samePoint(field.value.take, at) || ordinal >= points.count(at)) {
        return false;
    }
    const write = code.body.row(points.operation(at, ordinal)).operation;
    if (!is<Write>(write)) {
        return false;
    }
    const place = code.body.place(write.place);
    if (!is<Id<Slot>>(place.root) || !place.root.same(receiver) || place.steps.count !== 1) {
        return false;
    }
    const step = code.body.step(code.body.at(place.steps, 0));
    return is<FieldStep>(step) && step.position === field.position;
}

function construction(code: Verified, points: PointUses, id: ExpressionRef, value: Construct<Child>): boolean {
    const tree = code.body.structure();
    const complete = value.complete;
    if (!binding(tree, value.receiver) || !owns(tree, id, complete) || !is<Complete>(phase(tree, complete))) {
        return false;
    }
    const receiver = rowAt(tree.bindings, value.receiver.position).slot;
    const count = points.count(complete);
    const finish = count === 0 ? null : code.body.row(points.operation(complete, count - 1)).operation;
    const record = is<FinishRecord>(finish);
    let writes: uint32 = 0;
    let first: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(value.parts); i += 1) {
        const part = rowAt(value.parts, i);
        if (is<Initializer<Child>>(part)) {
            const at = part.install;
            if (!owns(tree, id, at) || !samePoint(part.value.take, at) || at.phase < first) {
                return false;
            }
            if (samePoint(at, complete)) {
                if (record) {
                    if (!fieldWrite(code, points, receiver, part, writes)) {
                        return false;
                    }
                    writes += 1;
                }
                first = at.phase;
            } else if (is<Enter>(phase(tree, at))) {
                if (points.count(at) !== 1 || !is<ArrayBuild>(code.body.row(points.operation(at, 0)).operation)) {
                    return false;
                }
                first = at.phase;
            } else {
                if (!is<Install>(phase(tree, at)) || (record && !fieldWrite(code, points, receiver, part, 0))) {
                    return false;
                }
                first = at.phase + 1;
            }
        } else if (is<AppendRange<Child>>(part)) {
            if (
                !owns(tree, id, part.install) ||
                !samePoint(part.source.take, part.install) ||
                part.install.phase < first
            ) {
                return false;
            }
            first = part.install.phase + 1;
        } else {
            if (!binding(tree, part.binding)) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                if (!samePoint(field.install, complete) || !samePoint(field.value.take, complete)) {
                    return false;
                }
                if (record && !fieldWrite(code, points, receiver, field, writes)) {
                    return false;
                }
                writes += 1;
                first = complete.phase;
            }
        }
    }
    if (is<FinishRecord>(finish) && (!finish.object.same(receiver) || count !== writes + 1)) {
        return false;
    }
    return complete.phase >= first;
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
            if (!construction(code, points, id, kind)) {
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
        if (is<Protect>(op)) {
            if (!is<Protected>(kind) || !is<Enter>(step)) {
                return false;
            }
            const pending = kind.pending;
            const last = op.finalizer;
            const handler = kind.handler;
            const caught = op.handler;
            if (handler === null ? caught !== null : caught === null) {
                return false;
            }
            if (
                handler !== null &&
                handler.error !== null &&
                (caught === null || !rowAt(tree.bindings, handler.error.position).slot.same(caught.error))
            ) {
                return false;
            }
            return pending === null
                ? last === null
                : last !== null && rowAt(tree.bindings, pending.position).slot.same(last.pending);
        }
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
    // Carry the writing arm into nested blocks in the same walk.
    let writing = zeros(code.body.operationCount());
    if (!validDeliveries(code, points, writing)) {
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
    const points = new PointUses(code, new Fillers(code.body));
    if (!points.valid || !expressions(code, points)) {
        return false;
    }
    let statements = new Statements(code.body.structure());
    return statements.valid(code.body.structure()) && ordered(code, statements, points);
}
