import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    Compare as Comparison,
    Call as Invoke,
    Cast,
    Conditional,
    Construct,
    type ExpressionKind,
    Field,
    Interpolate,
    Scalar,
    Projection,
    Read,
} from "../../../core/bodies/expressions.js";
import type { Child, OpenScalar, OpenQuotation, Pause } from "../../../core/bodies/links.js";
import { Choose, type StatementKind, Traversal } from "../../../core/bodies/statements.js";
import {
    Acquire,
    BindingRef,
    ExpressionRef,
    Point,
    SelectPlace,
    StatementRef,
    sameNode,
    samePoint,
} from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { expressionInputs } from "../../../core/bodies/children.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../../platform/list.js";
import { ArrayBuild, Join, Widen } from "../../../core/operations/build.js";
import { Id } from "../../../base/identity/id.js";
import { filled, type Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import {
    type ActionId,
    type Support,
    EndRemaining,
    Install,
    Lose,
    Possible,
    RunEnd,
} from "../../../core/bodies/release.js";
import {
    slotOf,
    type Use,
    type Verified,
    useChange,
    useLend,
    usePut,
    useRead,
    useTake,
} from "../../../core/bodies/verified.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Arithmetic, Compare, Convert, Not, Test, Unary } from "../../../core/operations/compute.js";
import { Advance, Choose as Branch, Loop, Protect, Scope } from "../../../core/operations/control.js";
import type { Operation, OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../../core/operations/transfer.js";
import { Value } from "../../../core/bodies/ways.js";
import type { Block } from "../../../core/storage/block.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    SharedStep,
    TargetStep,
    Place,
    type PlaceId,
} from "../../../core/storage/place.js";
import { type Slot, type SlotId, isLocal, isTemporary } from "../../../core/storage/slot.js";
import { type borrow, is, move, type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";

import { Unpack } from "../../../core/operations/parts.js";
import { choiceSource } from "../selection/sources.js";
import { stableRead, type Transfers } from "../selection/transfers.js";
import { suspends } from "../../../core/bodies/walk.js";
import { type Outline, Spot } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import { separationPoint } from "./exits.js";
import { type Access, Separation, CopyValue, Lend, MoveValue, SelectOnly } from "./events.js";

// A new value needs an address before it can be lent. A mutable
// loan itself prevents Fillers from treating this home as unchanged.
export function producedBacking(
    code: Verified,
    points: PointUses,
    makers: Fillers,
    ref: ExpressionRef,
    slot: SlotId | null,
): SlotId | null {
    if (slot === null || !isTemporary(code.body.slot(slot))) {
        return null;
    }
    // A parent's conversion can create the referent of this exact loan.
    const maker = makers.source(slot);
    if (maker !== null && code.reached(maker) && is<Widen>(code.body.row(maker).operation)) {
        const point = code.body.structure().link(maker).point;
        const take = points.edge(ref).take;
        if (sameNode(point.node, take.node) && point.phase < take.phase) {
            return slot;
        }
    }
    const end = points.observed(ref);
    for (let i: uint32 = 0; i <= end.phase; i += 1) {
        const at = new Point(ref, i);
        for (let j: uint32 = 0; j < points.count(at); j += 1) {
            const id = points.operation(at, j);
            const result = filled(code.body, code.body.row(id).operation);
            if (result !== null && result.same(slot) && code.reached(id)) {
                return slot;
            }
        }
    }
    return null;
}

// A widened loan retains its backing. Compare storage with the type actually
// delivered, never with the narrowed view at the original borrow.
export function wholeBacking(code: Verified, use: Use): PlaceId | null {
    const subject = use.subject;
    if (!is<Id<Slot>>(subject) || use.support.count !== 1) {
        return null;
    }
    const delivered = code.body.slot(subject);
    if (delivered.content.owned()) {
        return null;
    }
    const right = code.support(code.at(use.support, 0));
    const grant = right.grant;
    if (grant === null || right.parent !== null || right.through.count !== 0) {
        return null;
    }
    const op = code.body.row(grant).operation;
    if (!is<Borrow>(op)) {
        return null;
    }
    const storage = wholeSlot(code.body, right.backing);
    const original = wholeSlot(code.body, op.place);
    if (storage === null || original === null || !storage.same(original)) {
        return null;
    }
    const owner = code.body.slot(storage);
    return owner.content.owned() && owner.type.same(delivered.type) ? right.backing : null;
}

function access(op: Operation): PlaceId | null {
    if (is<Copy>(op)) {
        return op.place;
    }
    if (is<Borrow>(op)) {
        return op.place;
    }
    return is<Write>(op) ? op.place : null;
}

// Direct arm and field projections only. No step may follow a loan.
// Even a write of the same variant to the whole slot ends this proof.
function arm(code: Verified, place: PlaceId, root: SlotId, write: boolean): TypeId | null {
    const row = code.body.place(place);
    const slot = row.root;
    if (!is<Id<Slot>>(slot) || !slot.same(root)) {
        return null;
    }
    const steps = row.steps;
    if (steps.count === 0 || (write && steps.count === 1)) {
        return null;
    }
    const first = code.body.step(code.body.at(steps, 0));
    if (!is<ArmStep>(first)) {
        return null;
    }
    return plainFields(code, place, 1) ? first.type : null;
}

export function plainFields(code: Verified, place: PlaceId, first: uint32): boolean {
    const steps = code.body.place(place).steps;
    for (let i = first; i < steps.count; i += 1) {
        if (!is<FieldStep>(code.body.step(code.body.at(steps, i)))) {
            return false;
        }
    }
    return true;
}

function clean(code: Verified, id: OperationId): boolean {
    if (!code.completes(id) || code.fails(id)) {
        return false;
    }
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const answer = code.answer(code.at(starts, i));
        if (!is<Possible>(answer)) {
            continue;
        }
        const first = code.route(answer.route).first;
        if (first === null) {
            continue;
        }
        const action = code.action(first);
        const work = action.work;
        if (!is<Install>(work) || !work.write.same(id) || action.then !== null) {
            return false;
        }
    }
    return true;
}

// Lowering can wrap a single field assignment in its own statement scope.
// Inspect the actual exit of each wrapper before looking through it.
function statement(code: Verified, block: Block, position: uint32): OperationId | null {
    let id = code.body.operation(block, position);
    while (code.reached(id)) {
        const op = code.body.row(id).operation;
        if (!is<Scope>(op)) {
            return id;
        }
        if (op.body.count !== 1 || !clean(code, id)) {
            return null;
        }
        id = code.body.operation(op.body, 0);
    }
    return null;
}

export function stableArm(code: Verified, block: Block, first: uint32, last: uint32): boolean {
    if (first >= last || last >= block.count) {
        return false;
    }
    const start = statement(code, block, first);
    if (start === null || !clean(code, start)) {
        return false;
    }
    const op = code.body.row(start).operation;
    const source = access(op);
    if (source === null) {
        return false;
    }
    const root = code.body.place(source).root;
    if (!is<Id<Slot>>(root) || !code.body.slot(root).content.owned()) {
        return false;
    }
    const initial = filled(code.body, op);
    if (initial !== null && initial.same(root)) {
        return false;
    }
    const type = arm(code, source, root, is<Write>(op));
    if (type === null) {
        return false;
    }
    for (let i = first + 1; i <= last; i += 1) {
        const id = statement(code, block, i);
        if (id === null || !clean(code, id)) {
            return false;
        }
        const next = code.body.row(id).operation;
        const result = filled(code.body, next);
        if (result !== null && result.same(root)) {
            return false;
        }
        const place = access(next);
        if (place !== null) {
            const member = arm(code, place, root, is<Write>(next));
            if (member === null || !member.same(type)) {
                return false;
            }
        } else if (i === last || !is<Pin | Unpin | Unary | Arithmetic | Compare | Convert | Not | Test>(next)) {
            return false;
        }
    }
    return true;
}

function immediate(code: Verified, fillers: Fillers, slot: SlotId): boolean {
    const loan = fillers.waitingLoan(slot);
    if (loan === null) {
        return false;
    }
    const place = code.body.place(loan.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || !code.body.slot(root).content.owned()) {
        return false;
    }
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = code.body.step(code.body.at(place.steps, i));
        if (!is<FieldStep | ArmStep | ElementStep>(step)) {
            return false;
        }
    }
    return true;
}

// This answers only when the two immediate arguments become active.
// It never changes when either address is formed or when either loan ends.
export function jointActivation(
    code: Verified,
    fillers: Fillers,
    call: OperationId,
    left: uint32,
    right: uint32,
): boolean {
    if (left === right || !code.reached(call)) {
        return false;
    }
    const op = code.body.row(call).operation;
    if (!is<Call>(op) || left >= op.inputs.count || right >= op.inputs.count) {
        return false;
    }
    const a = code.body.taken(code.body.at(op.inputs, left));
    const b = code.body.taken(code.body.at(op.inputs, right));
    return (
        is<Id<Slot>>(a) && is<Id<Slot>>(b) && !a.same(b) && immediate(code, fillers, a) && immediate(code, fillers, b)
    );
}

export function endedSlot(code: Verified, id: ActionId): SlotId | null {
    const work = code.action(id).work;
    if (is<RunEnd>(work)) {
        return slotOf(code, code.release(work.step).place);
    }
    if (is<EndRemaining>(work)) {
        return code.remaining(work.parts).source;
    }
    return is<Lose>(work) && is<Value>(work.result) ? work.result.slot : null;
}

// The retained loan is private to one acquisition. A second use outside
// the predicates, even one attached to cleanup, still needs that home.
function original(code: Verified, points: PointUses, child: Child): PlaceId | null {
    const tree = code.body.structure();
    const row = rowAt(tree.expressions, child.expression.position);
    const place = points.place(child.expression);
    if (!is<Read>(row.kind) || place === null) {
        return null;
    }
    const root = row.kind.root;
    const path = code.body.place(place);
    const slot = path.root;
    if (!is<BindingRef>(root) || !is<Id<Slot>>(slot) || !slot.same(rowAt(tree.bindings, root.position).slot)) {
        return null;
    }
    const steps = path.steps;
    if (steps.count === 0 || (steps.count === 1 && is<TargetStep>(code.body.step(code.body.at(steps, 0))))) {
        return place;
    }
    return null;
}

function predicates(code: Verified, choice: Choose<Child>, held: SlotId): Uint32Vector | null {
    const tree = code.body.structure();
    // An arm has one key for each of its labels.
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(choice.arms); i += 1) {
        count += rowCount(rowAt(choice.arms, i).keys);
    }
    let reads = new Uint32Vector(count);
    for (let i: uint32 = 0; i < rowCount(choice.arms); i += 1) {
        const arm = rowAt(choice.arms, i);
        if (arm.guard !== null || (rowCount(arm.keys) !== 0 && arm.constants === null)) {
            return null;
        }
        for (let k: uint32 = 0; k < rowCount(arm.keys); k += 1) {
            const key = rowAt(arm.keys, k).expression;
            const test = rowAt(tree.expressions, key.position);
            if (!is<Comparison<Child>>(test.kind)) {
                return null;
            }
            const left = test.kind.left.expression;
            const value = rowAt(tree.expressions, left.position);
            if (!is<Read>(value.kind)) {
                return null;
            }
            const root = value.kind.root;
            if (!is<BindingRef>(root) || !rowAt(tree.bindings, root.position).slot.same(held)) {
                return null;
            }
            reads.append(left.position);
        }
    }
    return move(reads);
}

export function directSubjects(code: Verified, points: PointUses, counts: Uint32Vector): Uint32Vector {
    const tree = code.body.structure();
    let sources = zeros(rowCount(tree.expressions));
    if (points.valid) {
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const choice = rowAt(tree.statements, i);
            if (!is<Choose<Child>>(choice.kind)) {
                continue;
            }
            const place = original(code, points, choice.kind.subject);
            const take = choice.kind.subject.take;
            if (place === null || points.count(take) !== 1) {
                continue;
            }
            const op = code.body.row(points.operation(take, 0)).operation;
            const held = is<Write>(op) ? wholeSlot(code.body, op.place) : null;
            if (held === null || !isTemporary(code.body.slot(held))) {
                continue;
            }
            const reads = predicates(code, choice.kind, held);
            if (reads === null) {
                continue;
            }
            if (counts.at(held.position) === reads.count()) {
                sources.replace(choice.kind.subject.expression.position, place.position + 1);
                for (let j: uint32 = 0; j < reads.count(); j += 1) {
                    sources.replace(reads.at(j), place.position + 1);
                }
            }
        }
    }
    return move(sources);
}

function useAccess(code: Verified, use: Use, program: Program, type: TypeId): Access | null {
    if (use.action.same(usePut) || use.action.same(useChange)) {
        return new SelectOnly();
    }
    if (use.action.same(useLend) || (use.action.same(useTake) && !use.access.owned())) {
        return new Lend();
    }
    const subject = use.subject;
    if (is<Id<Slot>>(subject) && !code.body.slot(subject).content.owned()) {
        return new Lend();
    }
    if (use.action.same(useTake)) {
        return new MoveValue();
    }
    if (use.action.same(useRead)) {
        return program.implicit(type) ? new CopyValue() : new Lend();
    }
    return null;
}

// A take of the result slot says nothing about whether the operand
// copied or consumed its source. A destructive load has its own take.
function consumesPlace(code: Verified, id: OperationId, operation: Move): boolean {
    const source = code.body.place(operation.place);
    const root = source.root;
    if (!is<Id<Slot>>(root) || !code.body.slot(root).content.owned()) {
        return false;
    }
    for (let i: uint32 = 0; i < source.steps.count; i += 1) {
        if (is<TargetStep>(code.body.step(code.body.at(source.steps, i)))) {
            return false;
        }
    }
    const uses = code.uses(id);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const subject = use.subject;
        const result = use.recipient;
        if (is<Id<Place>>(subject) && subject.same(operation.place)) {
            return (
                use.action.same(useTake) && use.access.owned() && is<Id<Slot>>(result) && result.same(operation.result)
            );
        }
    }
    return false;
}

// No separate load is needed for a retained binding or a slot
// already delivered by decomposition of its owned source.
function retainedTake(code: Verified, makers: Fillers, points: PointUses, child: Child, taken: SlotId): boolean {
    const ref = child.expression;
    const convert = child.convert;
    let slot = taken;
    if (convert !== null && points.count(convert) === 1) {
        const at = points.operation(convert, 0);
        const maker = makers.source(taken);
        const op = code.body.row(at).operation;
        if (maker !== null && maker.same(at) && is<Widen>(op) && is<Id<Slot>>(op.value)) {
            slot = op.value;
        }
    }
    const tree = code.body.structure();
    const expression = rowAt(tree.expressions, ref.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = expression.kind;
    if (is<Read>(kind)) {
        return is<BindingRef>(kind.root) && rowAt(tree.bindings, kind.root.position).slot.same(slot);
    }
    if (!is<Projection<Child>>(kind) || !is<Field>(kind.part)) {
        return false;
    }
    const source = makers.only(slot);
    const base = rowAt(tree.expressions, kind.base.expression.position);
    if (!is<Unpack>(source) || !is<Read>(base.kind) || !is<BindingRef>(base.kind.root)) {
        return false;
    }
    return (
        code.body.slot(source.value).content.owned() &&
        rowAt(tree.bindings, base.kind.root.position).slot.same(source.value) &&
        kind.part.position < source.parts.count &&
        code.body.at(source.parts, kind.part.position).same(slot)
    );
}

function acquisition(transfers: Transfers, id: OperationId): Access {
    if (transfers.lends(id)) {
        return new Lend();
    }
    return transfers.moves(id) ? new MoveValue() : new CopyValue();
}

export function modeOf(
    program: Program,
    transfers: Transfers,
    points: PointUses,
    makers: Fillers,
    child: Child,
): Access | null {
    const code: borrow<Verified> = transfers.code;
    const tree = code.body.structure();
    const ref = child.expression;
    const take = child.take;
    const parent = take.node;
    if (
        is<StatementRef>(parent) &&
        is<SelectPlace>(rowAt(rowAt(tree.statements, parent.position).site.phases, take.phase))
    ) {
        return new SelectOnly();
    }
    if (
        is<ExpressionRef>(parent) &&
        is<SelectPlace>(rowAt(rowAt(tree.expressions, parent.position).site.phases, take.phase))
    ) {
        return new SelectOnly();
    }
    const expression = rowAt(tree.expressions, ref.position);
    const at = points.observed(ref);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = expression.kind;
    if (is<Conditional<Child>>(kind)) {
        const at = kind.installs.yes;
        if (at !== null && points.count(at) === 1 && transfers.lends(points.operation(at, 0))) {
            return new Lend();
        }
    }
    const load = is<Read>(kind) || is<Projection<Child>>(kind);
    if (load) {
        const acquire = is<Read>(kind) ? kind.acquire : is<Projection<Child>>(kind) ? kind.acquire : null;
        let point = acquire ?? at;
        if (acquire === null && is<ExpressionRef>(parent)) {
            const owner = rowAt(tree.expressions, parent.position);
            if (is<Cast<Child>>(owner.kind) && is<Acquire>(rowAt(owner.site.phases, take.phase))) {
                point = take;
            }
        }
        for (let i: uint32 = 0; i < points.count(point); i += 1) {
            const id = points.operation(point, i);
            const op = code.body.row(id).operation;
            if (is<Copy>(op)) {
                return acquisition(transfers, id);
            }
            if (is<Move>(op)) {
                return consumesPlace(code, id, op) ? new MoveValue() : null;
            }
            if (is<Borrow>(op)) {
                return new Lend();
            }
        }
    }
    const ids = points.takes(ref);
    if (ids.count() !== 0) {
        const use = code.use(ids.at(0));
        const subject = use.subject;
        if (is<Id<Slot>>(subject)) {
            const maker = makers.source(subject);
            if (maker !== null && is<Copy>(code.body.row(maker).operation)) {
                return isTemporary(code.body.slot(subject)) ? acquisition(transfers, maker) : new CopyValue();
            }
        }
        const action = useAccess(code, use, program, expression.type);
        if (
            load &&
            is<MoveValue>(action) &&
            (!is<Id<Slot>>(subject) || !retainedTake(code, makers, points, child, subject))
        ) {
            return null;
        }
        return action;
    }
    if (!child.mode.owned()) {
        return new Lend();
    }
    if (program.implicit(expression.type)) {
        return new CopyValue();
    }
    // An owned result can be delivered directly into its destination,
    // including at resume. A place still needs a verified load.
    if (load || is<OpenScalar>(kind) || is<OpenQuotation>(kind)) {
        return null;
    }
    return new MoveValue();
}

function unchanged(
    selected: Facts,
    number: uint32,
    source: SlotId,
    outline: Outline | null,
    loop: OperationId | null,
): boolean {
    let seen = zeros(selected.loans.nodes.count());
    let pending = new Uint32Vector(selected.loans.nodes.count());
    const first = selected.loans.nodes.slot(number, source);
    seen.replace(first, 1);
    pending.append(first);
    while (pending.count() !== 0) {
        const node = pending.pop();
        const changed =
            outline !== null && loop !== null
                ? selected.loans.changedDuring(node, number, outline, loop)
                : selected.loans.changed(node) || selected.loans.replaced(node);
        if (changed) {
            return false;
        }
        for (let edge = selected.loans.firstFrom(node); edge !== 0; edge = selected.loans.nextFrom(edge)) {
            const next = selected.loans.edge(edge - 1).to;
            if (seen.at(next) === 0) {
                seen.replace(next, 1);
                pending.append(next);
            }
        }
        for (let edge = selected.loans.firstTo(node); edge !== 0; edge = selected.loans.nextTo(edge)) {
            const next = selected.loans.edge(edge - 1).from;
            if (seen.at(next) === 0) {
                seen.replace(next, 1);
                pending.append(next);
            }
        }
    }
    return true;
}

export function unchangedSource(
    code: Verified,
    points: PointUses,
    selected: Facts,
    number: uint32,
    source: Child,
): boolean {
    const expression = rowAt(code.body.structure().expressions, source.expression.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = expression.kind;
    if (!is<Invoke<Child, Target>>(kind) || kind.receiver === null) {
        return false;
    }
    const keys = points.takes(kind.receiver.expression);
    if (keys.count() !== 1) {
        return false;
    }
    const subject = code.use(keys.at(0)).subject;
    return is<Id<Slot>>(subject) && unchanged(selected, number, subject, null, null);
}

// Only a locally owned collection can discard effects from earlier or
// later rounds of an enclosing loop. A captured or suspended owner keeps
// the whole-program check, including changes through another task.
function activeLoop(
    code: Verified,
    outline: Outline,
    selected: Facts,
    number: uint32,
    request: OperationId,
): OperationId | null {
    const tree = code.body.structure();
    const node = tree.link(request).point.node;
    if (!is<StatementRef>(node)) {
        return null;
    }
    const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, node.position).kind;
    if (!is<Traversal<Child, Pause, Point>>(kind)) {
        return null;
    }
    const read = rowAt(tree.expressions, kind.source.expression.position);
    if (!is<Read>(read.kind) || !is<BindingRef>(read.kind.root)) {
        return null;
    }
    const slot = rowAt(tree.bindings, read.kind.root.position).slot;
    const owner = code.body.slot(slot);
    if (
        !owner.content.owned() ||
        !isLocal(owner) ||
        selected.lifetimes.escapes(selected.loans.nodes.slot(number, slot))
    ) {
        return null;
    }
    let block = outline.spot(request).block;
    while (block !== 0) {
        const outer = new Id<OperationRow>(outline.owner(block) - 1);
        if (is<Loop>(code.body.row(outer).operation)) {
            return outer;
        }
        block = outline.spot(outer).block;
    }
    return null;
}

export function unchangedElements(
    code: Verified,
    outline: Outline,
    selected: Facts,
    number: uint32,
    request: OperationId,
): boolean {
    const op = code.body.row(request).operation;
    return (
        is<Advance>(op) &&
        unchanged(selected, number, op.source, outline, activeLoop(code, outline, selected, number, request))
    );
}

// The read argument can be a loan of a widened copy. Each temporary
// must belong to this chain alone, including its use by the call.
export function borrowedCopy(
    code: Verified,
    makers: Fillers,
    counts: Uint32Vector,
    maker: OperationId,
): OperationId | null {
    const op = code.body.row(maker).operation;
    if (
        !is<Borrow>(op) ||
        !op.access.read() ||
        !isTemporary(code.body.slot(op.result)) ||
        counts.at(op.result.position) !== 1
    ) {
        return null;
    }
    let slot = wholeSlot(code.body, op.place);
    for (let i: uint32 = 0; i < code.body.slotCount() && slot !== null; i += 1) {
        if (!isTemporary(code.body.slot(slot)) || counts.at(slot.position) !== 1) {
            return null;
        }
        const source = makers.source(slot);
        if (source === null || !code.reached(source)) {
            return null;
        }
        const operation = code.body.row(source).operation;
        if (is<Copy>(operation)) {
            return source;
        }
        if (!is<Widen>(operation) || !is<Id<Slot>>(operation.value)) {
            return null;
        }
        slot = operation.value;
    }
    return null;
}

// Charge an indirect read at the call before selecting moves. The copy is
// still an independent acquisition, even when the call can use its source.
export function readHandoffs(
    code: Verified,
    outline: Outline,
    points: PointUses,
    makers: Fillers,
    counts: Uint32Vector,
): Uint32Vector | null {
    let result: Uint32Vector | null = null;
    if (!points.valid) {
        return null;
    }
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        const slot = use.subject;
        const site = use.site;
        if (
            !use.action.same(useTake) ||
            !use.access.read() ||
            use.until.count !== 0 ||
            !is<Id<Slot>>(slot) ||
            !is<Id<OperationRow>>(site) ||
            !code.reached(site) ||
            !is<Call>(code.body.row(site).operation)
        ) {
            continue;
        }
        const maker = makers.source(slot);
        const source = maker === null ? null : borrowedCopy(code, makers, counts, maker);
        if (source !== null && stableRead(code, outline, source, site, points)) {
            if (result === null) {
                result = zeros(code.body.operationCount());
            }
            result.replace(source.position, site.position + 1);
        }
    }
    return move(result);
}

// Find the immediate child containing this operation. A call nested in a
// later argument belongs to that argument, not to the enclosing call.
function containingChild(points: PointUses, owner: ExpressionRef, at: ExpressionRef): ExpressionRef | null {
    let current = at;
    while (true) {
        const parent = points.parent(current);
        if (!is<ExpressionRef>(parent)) {
            return null;
        }
        if (sameNode(parent, owner)) {
            return current;
        }
        current = parent;
    }
}

function laterSibling(
    code: Verified,
    points: PointUses,
    maker: OperationId,
    site: OperationId,
    next: OperationId,
): boolean {
    const tree = code.body.structure();
    const start = tree.link(maker).point;
    const earlier = start.node;
    const owner = tree.link(site).point.node;
    const work = tree.link(next).point.node;
    if (!is<ExpressionRef>(earlier) || !is<ExpressionRef>(owner) || !is<ExpressionRef>(work)) {
        return false;
    }
    const edge = points.edge(earlier);
    if (
        !sameNode(points.parent(earlier), owner) ||
        !sameNode(edge.take.node, owner) ||
        start.phase > points.observed(earlier).phase ||
        edge.decision !== null ||
        edge.convert !== null
    ) {
        return false;
    }
    const row = rowAt(tree.expressions, owner.position);
    const array = is<Construct<Child>>(row.kind) && is<ArrayBuild>(code.body.row(site).operation);
    if (!array && !is<Scalar<Child> | Comparison<Child> | Invoke<Child, Target> | Interpolate<Child>>(row.kind)) {
        return false;
    }
    // The interval visits only later operations in this block. Strict
    // operands run in order, so a distinct child here is a later sibling.
    const later = containingChild(points, owner, work);
    if (later === null || sameNode(later, earlier)) {
        return false;
    }
    const sibling = points.edge(later);
    return (
        sibling.decision === null &&
        sameNode(sibling.take.node, owner) &&
        (!array || samePoint(sibling.take, edge.take))
    );
}

// A target may emit a saved observation as a statement. An earlier
// call, including one nested inside an infallible computation, has to
// finish before that statement. No effect belongs to an untaken arm.
export function observationEffect(code: Verified, points: PointUses, ref: ExpressionRef): boolean {
    const tree = code.body.structure();
    if (is<Read>(rowAt(tree.expressions, ref.position).kind)) {
        return false;
    }
    let pending = createList<ExpressionRef>();
    appendRow(pending, ref);
    while (rowCount(pending) !== 0) {
        const current = popRow(pending);
        const row = rowAt(tree.expressions, current.position);
        for (let i: uint32 = 0; i < rowCount(row.site.phases); i += 1) {
            const at = new Point(current, i);
            for (let j: uint32 = 0; j < points.count(at); j += 1) {
                const id = points.operation(at, j);
                if (code.reached(id) && (code.fails(id) || is<Call>(code.body.row(id).operation))) {
                    return true;
                }
            }
        }
        const children = expressionInputs(row);
        for (let i: uint32 = 0; i < rowCount(children); i += 1) {
            appendRow(pending, rowAt(children, i).expression);
        }
    }
    return false;
}

export function beforeSavedOperand(code: Verified, points: PointUses, ref: ExpressionRef): SlotId | null {
    const row = rowAt(code.body.structure().expressions, ref.position);
    const observed = points.observed(ref);
    for (let i = observed.phase + 1; i !== 0; i -= 1) {
        const at = new Point(ref, i - 1);
        for (let j = points.count(at); j !== 0; j -= 1) {
            const id = points.operation(at, j - 1);
            const slot = filled(code.body, code.body.row(id).operation);
            if (
                slot !== null &&
                code.reached(id) &&
                isTemporary(code.body.slot(slot)) &&
                code.body.slot(slot).type.same(row.type) &&
                code.body.slot(slot).content.owned()
            ) {
                return slot;
            }
        }
    }
    const choice = choiceSource(code, points, ref);
    return choice !== null && code.body.slot(choice.slot).type.same(row.type) ? choice.slot : null;
}

// The verifier can record the same grant at acquisition and at use.
// These rows do not create a second consumer of the loan temporary.
export function directRights(code: Verified, maker: OperationId, use: Use, rights: List<Support>): boolean {
    if (use.support.count === 0) {
        return rowCount(rights) === 0;
    }
    const site = use.site;
    const loan = code.body.row(maker).operation;
    if (
        use.support.count !== 1 ||
        !use.action.same(useTake) ||
        !use.access.read() ||
        !is<Id<OperationRow>>(site) ||
        !is<Call>(code.body.row(site).operation) ||
        !is<Borrow>(loan) ||
        !loan.access.read() ||
        code.fails(maker)
    ) {
        return false;
    }
    const place = code.body.place(loan.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || isTemporary(code.body.slot(root))) {
        return false;
    }
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = code.body.step(code.body.at(place.steps, i));
        if (!is<FieldStep | SharedStep>(step) && !(i === 0 && is<TargetStep>(step))) {
            return false;
        }
    }
    const support = code.support(code.at(use.support, 0));
    for (let i: uint32 = 0; i <= rowCount(rights); i += 1) {
        const right = i === 0 ? support : rowAt(rights, i - 1);
        if (
            right.grant === null ||
            !right.grant.same(maker) ||
            !right.access.read() ||
            !right.at.same(support.at) ||
            !right.backing.same(loan.place) ||
            right.parent !== null ||
            right.needsParent ||
            right.through.count !== 0
        ) {
            return false;
        }
    }
    return true;
}

export function requiresSave(
    code: Verified,
    outline: Outline,
    maker: OperationId,
    site: OperationId,
    operands: PointUses | null,
): boolean {
    const from = outline.spot(maker);
    const to = outline.spot(site);
    if (from.block !== to.block || to.position <= from.position) {
        return true;
    }
    let crossed = false;
    for (let i = from.position + 1; i < to.position; i += 1) {
        const next = outline.operation(code.body, new Spot(from.block, i));
        if (!code.reached(next)) {
            continue;
        }
        const op = code.body.row(next).operation;
        if (!code.completes(next) || suspends(op) || is<Loop | Scope | Protect>(op)) {
            return true;
        }
        if (
            is<Branch>(op) &&
            (!is<Copy>(code.body.row(maker).operation) || !is<Compare | Join>(code.body.row(site).operation))
        ) {
            return true;
        }
        // Unpin closes a verifier reservation. It emits no release or other work.
        if (is<Copy | Borrow | Unpin>(op) && !code.fails(next)) {
            continue;
        }
        if (operands === null || !laterSibling(code, operands, maker, site, next)) {
            return true;
        }
        crossed = true;
    }
    // Strict ordering fixes when a child runs. A read still needs its old
    // value if a later argument can change the place through a loan.
    return (
        crossed &&
        is<Copy>(code.body.row(maker).operation) &&
        (operands === null || !stableRead(code, outline, maker, site, operands))
    );
}

// The operation that observes the place can belong to the child's own
// phases or to the operation that takes the child directly.
export function separated(code: Verified, points: PointUses, ref: ExpressionRef): Separation | null {
    if (code.cutCount() === 0) {
        return null;
    }
    const tree = code.body.structure();
    const place = points.place(ref);
    const keys = points.takes(ref);
    for (let i: uint32 = 0; i < code.cutCount(); i += 1) {
        const cut = code.cut(i);
        for (let j: uint32 = 0; j < cut.reads.count(); j += 1) {
            const read = cut.reads.at(j);
            let refers = sameNode(tree.link(read).point.node, ref);
            for (let k: uint32 = 0; !refers && place !== null && k < keys.count(); k += 1) {
                const use = code.use(keys.at(k));
                const subject = use.subject;
                const site = use.site;
                refers = is<Id<OperationRow>>(site) && site.same(read) && is<Id<Place>>(subject) && subject.same(place);
            }
            if (refers) {
                const at = separationPoint(code, cut.boundary);
                let index: uint32 = 0;
                for (let prior: uint32 = 0; prior < i; prior += 1) {
                    if (
                        code.cut(prior).reads.count() !== 0 &&
                        samePoint(separationPoint(code, code.cut(prior).boundary), at)
                    ) {
                        index += 1;
                    }
                }
                return new Separation(at, index);
            }
        }
    }
    return null;
}
