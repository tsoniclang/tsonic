import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    Compare as Comparison,
    Call as Invoke,
    type ExpressionKind,
    Field,
    Projection,
    Read,
} from "../../../core/bodies/expressions.js";
import type { Child, OpenScalar, OpenQuotation, Pause } from "../../../core/bodies/links.js";
import { Choose } from "../../../core/bodies/statements.js";
import {
    Acquire,
    BindingRef,
    ExpressionRef,
    type Phase,
    Point,
    SelectPlace,
    StatementRef,
} from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import { ClosureBuild, Widen } from "../../../core/operations/build.js";
import { resultOf } from "../../../core/bodies/inputs.js";
import { Id } from "../../../base/identity/id.js";
import { filled, type Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import {
    type ActionId,
    EndRemaining,
    Install,
    Lose,
    Possible,
    RunEnd,
    type SupportId,
} from "../../../core/bodies/release.js";
import {
    type Subject,
    type Use,
    type Verified,
    useChange,
    useEnd,
    useLend,
    usePut,
    useRead,
    useTake,
} from "../../../core/bodies/verified.js";
import { Call, type Target, ValueTarget } from "../../../core/operations/call.js";
import { Arithmetic, Compare, Convert, Not, Test, Unary } from "../../../core/operations/compute.js";
import { Choose as Branch, Loop, Protect, Scope } from "../../../core/operations/control.js";
import type { Operation, OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../../core/operations/transfer.js";
import { Value } from "../../../core/bodies/ways.js";
import type { Block } from "../../../core/storage/block.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    TargetStep,
    Place,
    type PlaceId,
    selector,
} from "../../../core/storage/place.js";
import { InputSlot, type Slot, type SlotId, isLocal, isTemporary } from "../../../core/storage/slot.js";
import { type borrow, is, move, type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";

import { Unpack } from "../../../core/operations/parts.js";
import { roleImplicitCopy } from "../../../core/storage/origin.js";
import { suspends } from "../../../core/bodies/walk.js";
import { type Outline, Spot } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import { type Access, CopyValue, Lend, MoveValue, SelectOnly } from "./events.js";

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
    for (let i: uint32 = 1; i < steps.count; i += 1) {
        if (!is<FieldStep>(code.body.step(code.body.at(steps, i)))) {
            return null;
        }
    }
    return first.type;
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

export function slotOf(code: Verified, subject: Subject): SlotId | null {
    if (is<Id<Slot>>(subject)) {
        return subject;
    }
    if (is<Id<Place>>(subject)) {
        const root = code.body.place(subject).root;
        if (is<Id<Slot>>(root)) {
            return root;
        }
    }
    return null;
}

const constructed: uint32 = 1;
const called: uint32 = 2;
const other: uint32 = 4;

function initializesClosure(code: Verified, makers: Fillers, use: Use): boolean {
    const site = use.site;
    if (!is<Id<OperationRow>>(site)) {
        return false;
    }
    const op = code.body.row(site).operation;
    if (is<ClosureBuild>(op)) {
        return true;
    }
    if (!is<Write>(op) || wholeSlot(code.body, op.place) === null) {
        return false;
    }
    const source = op.value;
    return is<Id<Slot>>(source) && isTemporary(code.body.slot(source)) && is<ClosureBuild>(makers.only(source));
}

function invocation(code: Verified, use: Use, slot: SlotId): boolean {
    const site = use.site;
    if (!use.action.same(useRead) || use.order !== 0 || !is<Id<OperationRow>>(site)) {
        return false;
    }
    const op = code.body.row(site).operation;
    if (!is<Call>(op) || !is<ValueTarget>(op.target)) {
        return false;
    }
    const callee = op.target.callee;
    return is<Id<Slot>>(callee) && callee.same(slot);
}

function calleeLoad(code: Verified, makers: Fillers, use: Use, marks: Uint32Vector): boolean {
    const site = use.site;
    if (!is<Id<OperationRow>>(site)) {
        return false;
    }
    const op = code.body.row(site).operation;
    const subject = use.subject;
    if (!is<Id<Place>>(subject) || wholeSlot(code.body, subject) === null || !is<Borrow | Copy | Move>(op)) {
        return false;
    }
    const slot = resultOf(op);
    if (slot === null) {
        return false;
    }
    const source = makers.source(slot);
    return (
        isTemporary(code.body.slot(slot)) && source !== null && source.same(site) && marks.at(slot.position) === called
    );
}

export function directCalls(code: Verified, makers: Fillers): Uint32Vector {
    let marks = zeros(code.body.slotCount());
    // Summarize callee temporaries first. Argument reads and end actions
    // can belong to the same call as the callee, but have distinct roles.
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        if (use.action.same(useEnd)) {
            continue;
        }
        const subject = use.subject;
        const root = slotOf(code, subject);
        if (root === null) {
            continue;
        }
        const n = root.position;
        const before = marks.at(n);
        const local = isLocal(code.body.slot(root));
        if (use.action.same(usePut)) {
            if (local) {
                const first = (before & constructed) === 0 && initializesClosure(code, makers, use);
                marks.replace(n, before | (first ? constructed : other));
            }
        } else if (is<Id<Slot>>(subject)) {
            marks.replace(n, before | (invocation(code, use, root) ? called : other));
        } else if (!local) {
            marks.replace(n, other);
        }
    }
    // A local can be borrowed several times for separate direct calls.
    // A single non-callee use invalidates the permission for the binding.
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        const subject = use.subject;
        if (!is<Id<Place>>(subject) || use.action.same(useEnd) || use.action.same(usePut)) {
            continue;
        }
        const root = code.body.place(subject).root;
        if (is<Id<Slot>>(root) && (marks.at(root.position) & constructed) !== 0) {
            const role = calleeLoad(code, makers, use, marks) ? called : other;
            const before = marks.at(root.position);
            marks.replace(root.position, before | role);
        }
    }
    for (let i: uint32 = 0; i < marks.count(); i += 1) {
        const direct = marks.at(i) === (constructed | called);
        marks.replace(i, direct ? 1 : 0);
    }
    return move(marks);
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
    let reads = new Uint32Vector(rowCount(choice.arms));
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
function retainedTake(code: Verified, makers: Fillers, ref: ExpressionRef, slot: SlotId): boolean {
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

export function modeOf(
    program: Program,
    code: Verified,
    points: PointUses,
    makers: Fillers,
    child: Child,
): Access | null {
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
    const load = is<Read>(kind) || is<Projection<Child>>(kind);
    if (load) {
        const phases: borrow<List<Phase>> = expression.site.phases;
        for (let j: uint32 = 0; j <= at.phase; j += 1) {
            const index = at.phase - j;
            if (j !== 0 && !is<Acquire>(rowAt(phases, index))) {
                continue;
            }
            const point = new Point(ref, index);
            for (let i: uint32 = 0; i < points.count(point); i += 1) {
                const id = points.operation(point, i);
                const op = code.body.row(id).operation;
                if (is<Copy>(op)) {
                    return new CopyValue();
                }
                if (is<Move>(op)) {
                    return consumesPlace(code, id, op) ? new MoveValue() : null;
                }
                if (is<Borrow>(op)) {
                    return new Lend();
                }
            }
        }
    }
    const ids = points.takes(ref);
    if (ids.count() !== 0) {
        const use = code.use(ids.at(0));
        const subject = use.subject;
        if (is<Id<Slot>>(subject)) {
            const maker = makers.only(subject);
            if (is<Copy>(maker)) {
                return new CopyValue();
            }
        }
        const action = useAccess(code, use, program, expression.type);
        if (load && is<MoveValue>(action) && (!is<Id<Slot>>(subject) || !retainedTake(code, makers, ref, subject))) {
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

function unchanged(selected: Facts, number: uint32, source: SlotId): boolean {
    let seen = zeros(selected.loans.nodes.count());
    let pending = new Uint32Vector(selected.loans.nodes.count());
    const first = selected.loans.nodes.slot(number, source);
    seen.replace(first, 1);
    pending.append(first);
    while (pending.count() !== 0) {
        const node = pending.pop();
        if (selected.loans.changed(node) || selected.loans.replaced(node)) {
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
    source: Child | SlotId,
): boolean {
    if (is<Id<Slot>>(source)) {
        return unchanged(selected, number, source);
    }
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
    return is<Id<Slot>>(subject) && unchanged(selected, number, subject);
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

function preserved(code: Verified, slot: SlotId, id: OperationId): boolean {
    const op = code.body.row(id).operation;
    const uses = code.uses(id);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const transfer = use.action.same(useTake) || use.action.same(usePut);
        const changes = use.action.same(useChange) || use.access.mutable();
        if (changes || transfer) {
            const changed = slotOf(code, use.subject);
            if (changed !== null && changed.same(slot)) {
                return false;
            }
        }
        // A read loan can enter or leave its slot without changing its backing.
        const indirect = changes || (transfer && !(use.access.read() && is<Id<Slot>>(use.subject)));
        if (!indirect && !is<Call>(op)) {
            continue;
        }
        for (let j: uint32 = 0; j < use.support.count; j += 1) {
            const first = code.at(use.support, j);
            // A call may receive a change loan inside another input.
            if (!indirect && !code.support(first).access.mutable()) {
                continue;
            }
            let next: SupportId | null = first;
            while (next !== null) {
                const right = code.support(next);
                const backing = slotOf(code, right.backing);
                if (backing !== null && backing.same(slot)) {
                    return false;
                }
                next = right.parent;
            }
        }
    }
    return true;
}

// The copy may read through the incoming right. It cannot keep a local
// reborrow alive, or carry a loan in the value produced by the copy.
function protectedRoot(code: Verified, from: OperationId, place: PlaceId): boolean {
    const view = code.body.place(place);
    const root = view.root;
    const inputs = code.uses(from);
    let supported = false;
    let read = false;
    for (let j: uint32 = 0; j < inputs.count; j += 1) {
        const use = code.use(code.at(inputs, j));
        if (use.until.count !== 0) {
            return false;
        }
        if (use.support.count === 0) {
            continue;
        }
        if (!is<Id<Slot>>(root) || !use.action.same(useRead) || !use.access.read()) {
            return false;
        }
        for (let k: uint32 = 0; k < use.support.count; k += 1) {
            const right = code.support(code.at(use.support, k));
            const baseSlot = wholeSlot(code.body, right.backing);
            if (!right.at.same(place) || baseSlot === null || !baseSlot.same(root)) {
                return false;
            }
            if (right.parent !== null || right.needsParent || right.through.count !== 0) {
                return false;
            }
            supported = true;
            if (right.access.read()) {
                read = true;
            }
        }
    }
    if (!is<Id<Slot>>(root)) {
        return true;
    }
    const slot = code.body.slot(root);
    if (slot.content.owned()) {
        return !supported;
    }
    if (!is<InputSlot>(slot.role) || view.steps.count === 0) {
        return false;
    }
    if (!slot.content.read() && !supported) {
        return false;
    }
    for (let i: uint32 = 0; i < view.steps.count; i += 1) {
        const step = code.body.step(code.body.at(view.steps, i));
        if (i === 0) {
            if (!is<TargetStep>(step)) {
                return false;
            }
        } else if (!is<ArmStep | FieldStep>(step) && !(read && is<TargetStep | ElementStep>(step))) {
            return false;
        }
    }
    return true;
}

// Include the handoff itself. A sibling can have obtained a mutable
// right earlier and activate it only when the call begins.
export function stableRead(code: Verified, outline: Outline, source: OperationId, handoff: OperationId): boolean {
    const row = code.body.row(source);
    const copy = row.operation;
    if (!is<Copy>(copy) || !row.origin.role.same(roleImplicitCopy) || !protectedRoot(code, source, copy.place)) {
        return false;
    }
    const first = outline.spot(source);
    const last = outline.spot(handoff);
    if (first.block !== last.block || first.position >= last.position) {
        return false;
    }
    const view = code.body.place(copy.place);
    const root = view.root;
    for (let i = first.position + 1; i <= last.position; i += 1) {
        const by = outline.operation(code.body, new Spot(first.block, i));
        if (!code.reached(by)) {
            continue;
        }
        const op = code.body.row(by).operation;
        if (suspends(op) || is<Branch | Loop | Scope | Protect>(op)) {
            return false;
        }
        if (is<Id<Slot>>(root) && !preserved(code, root, by)) {
            return false;
        }
        for (let k: uint32 = 0; k < view.steps.count; k += 1) {
            const index = selector(code.body.step(code.body.at(view.steps, k)));
            if (index !== null && !preserved(code, index, by)) {
                return false;
            }
        }
    }
    return true;
}

export function requiresSave(
    code: Verified,
    outline: Outline,
    maker: OperationId,
    site: OperationId,
    suspended: boolean,
): boolean {
    const from = outline.spot(maker);
    const to = outline.spot(site);
    if (from.block !== to.block || to.position <= from.position || suspended) {
        return true;
    }
    for (let i = from.position + 1; i < to.position; i += 1) {
        const next = outline.operation(code.body, new Spot(from.block, i));
        if (!code.reached(next)) {
            continue;
        }
        const op = code.body.row(next).operation;
        if (code.fails(next) || !code.completes(next) || !is<Copy | Borrow>(op)) {
            return true;
        }
    }
    return false;
}
