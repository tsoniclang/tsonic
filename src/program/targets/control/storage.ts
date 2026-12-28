import { Id } from "../../../base/identity/id.js";
import { filled, type Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { Possible } from "../../../core/bodies/release.js";
import type { Use, Verified } from "../../../core/bodies/verified.js";
import { Call } from "../../../core/operations/call.js";
import { Arithmetic, Compare, Convert, Not, Test, Unary } from "../../../core/operations/compute.js";
import type { Operation, OperationId } from "../../../core/operations/operation.js";
import { Borrow, Copy, Pin, Unpin, Write } from "../../../core/operations/transfer.js";
import type { Block } from "../../../core/storage/block.js";
import { ArmStep, FieldStep, type PlaceId } from "../../../core/storage/place.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { is, type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";

// A widened loan retains its backing. Compare storage with the type actually
// delivered, never with the narrowed view at the original borrow.
export function wholeBacking(code: Verified, use: Use): PlaceId | null {
    const subject = use.subject;
    if (!is<Id<Slot>>(subject) || use.support.count !== 1) return null;
    const delivered = code.body.slot(subject);
    if (delivered.content.owned()) return null;
    const right = code.support(code.at(use.support, 0));
    const grant = right.grant;
    if (grant === null || right.parent !== null || right.through.count !== 0) return null;
    const op = code.body.row(grant).operation;
    if (!is<Borrow>(op)) return null;
    const storage = wholeSlot(code.body, right.backing);
    const original = wholeSlot(code.body, op.place);
    if (storage === null || original === null || !storage.same(original)) return null;
    const owner = code.body.slot(storage);
    return owner.content.owned() && owner.type.same(delivered.type) ? right.backing : null;
}

function access(op: Operation): PlaceId | null {
    if (is<Copy>(op)) return op.place;
    if (is<Borrow>(op)) return op.place;
    return is<Write>(op) ? op.place : null;
}

// Direct arm and field projections only. No step may follow a loan.
// Even a write of the same variant to the whole slot ends this proof.
function arm(code: Verified, place: PlaceId, root: SlotId, write: boolean): TypeId | null {
    const row = code.body.place(place);
    const slot = row.root;
    if (!is<Id<Slot>>(slot) || !slot.same(root)) return null;
    const steps = row.steps;
    if (steps.count === 0 || (write && steps.count === 1)) return null;
    const first = code.body.step(code.body.at(steps, 0));
    if (!is<ArmStep>(first)) return null;
    for (let i: uint32 = 1; i < steps.count; i += 1) {
        if (!is<FieldStep>(code.body.step(code.body.at(steps, i)))) return null;
    }
    return first.type;
}

function clean(code: Verified, id: OperationId): boolean {
    if (!code.completes(id) || code.fails(id)) return false;
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const answer = code.answer(code.at(starts, i));
        if (is<Possible>(answer) && code.route(answer.route).first !== null) return false;
    }
    return true;
}

export function stableArm(code: Verified, block: Block, first: uint32, last: uint32): boolean {
    if (first >= last || last >= block.count) return false;
    const start = code.body.operation(block, first);
    if (!code.reached(start)) return false;
    const op = code.body.row(start).operation;
    const source = access(op);
    if (source === null) return false;
    const root = code.body.place(source).root;
    if (!is<Id<Slot>>(root) || !code.body.slot(root).content.owned()) return false;
    const type = arm(code, source, root, is<Write>(op));
    if (type === null) return false;
    for (let i = first; i <= last; i += 1) {
        const id = code.body.operation(block, i);
        if (!code.reached(id) || (i < last && !clean(code, id))) return false;
        const next = code.body.row(id).operation;
        const result = filled(code.body, next);
        if (result !== null && result.same(root)) return false;
        const place = access(next);
        if (place !== null) {
            const member = arm(code, place, root, is<Write>(next));
            if (member === null || !member.same(type)) return false;
        } else if (i === last || !is<Pin | Unpin | Unary | Arithmetic | Compare | Convert | Not | Test>(next)) return false;
    }
    return true;
}

// This answers only when the two immediate arguments become active.
// It never changes when either address is formed or when either loan ends.
export function jointActivation(code: Verified, fillers: Fillers, call: OperationId, left: uint32, right: uint32): boolean {
    if (left === right || !code.reached(call)) return false;
    const op = code.body.row(call).operation;
    if (!is<Call>(op) || left >= op.inputs.count || right >= op.inputs.count) return false;
    const a = code.body.taken(code.body.at(op.inputs, left));
    const b = code.body.taken(code.body.at(op.inputs, right));
    return is<Id<Slot>>(a) && is<Id<Slot>>(b) && !a.same(b) && fillers.waits(a) && fillers.waits(b);
}
