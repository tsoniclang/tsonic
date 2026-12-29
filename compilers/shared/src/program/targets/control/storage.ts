import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Compare as Comparison, Read } from "../../../core/bodies/expressions.js";
import type { Child } from "../../../core/bodies/links.js";
import { Choose } from "../../../core/bodies/statements.js";
import { BindingRef } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { rowAt, rowCount } from "../../../platform/list.js";
import { ClosureBuild } from "../../../core/operations/build.js";
import { resultOf } from "../../../core/bodies/inputs.js";
import { Id } from "../../../base/identity/id.js";
import { filled, type Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { Install, Possible } from "../../../core/bodies/release.js";
import { type Subject, type Use, type Verified, useEnd, usePut, useRead } from "../../../core/bodies/verified.js";
import { Call, ValueTarget } from "../../../core/operations/call.js";
import { Arithmetic, Compare, Convert, Not, Test, Unary } from "../../../core/operations/compute.js";
import { Scope } from "../../../core/operations/control.js";
import type { Operation, OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../../core/operations/transfer.js";
import type { Block } from "../../../core/storage/block.js";
import { ArmStep, ElementStep, FieldStep, TargetStep, Place, type PlaceId } from "../../../core/storage/place.js";
import { type Slot, type SlotId, isLocal, isTemporary } from "../../../core/storage/slot.js";
import { is, move, type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";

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
function consumers(code: Verified): Uint32Vector {
    let counts = zeros(code.body.slotCount());
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        if (!use.action.same(usePut)) {
            const slot = slotOf(code, use.subject);
            if (slot !== null) {
                const previous = counts.at(slot.position);
                counts.replace(slot.position, previous + 1);
            }
        }
    }
    return move(counts);
}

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

export function directSubjects(code: Verified, points: PointUses): Uint32Vector {
    const tree = code.body.structure();
    let sources = zeros(rowCount(tree.expressions));
    let counts: Uint32Vector | null = null;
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
            if (counts === null) {
                counts = consumers(code);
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
