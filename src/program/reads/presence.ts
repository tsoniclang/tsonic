// Part 24 §5. Which search results are only tested for presence?
import { Id } from "../../base/identity/id.js";
import { behind, wholeSlot } from "../../core/bodies/fillers.js";
import type { Verified } from "../../core/bodies/verified.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { Find, Test } from "../../core/operations/compute.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { is, type uint32 } from "../../platform/core.js";
import { builtFind, builtFindLast, builtFound } from "../../types/builtins/operations.js";
import { kindAbsence, kindPosition } from "../../types/domains/domains.js";
import type { Program } from "../rows/program.js";
import type { SlotAccess } from "./slot-access.js";

function input(code: Verified, place: PlaceId, slot: SlotId): boolean {
    const whole = wholeSlot(code.body, place);
    if (whole !== null) return whole.same(slot);
    if (code.body.place(place).steps.count !== 1) return false;
    const loan = behind(code.body, place);
    return loan !== null && loan.same(slot) && code.body.slot(slot).content.read();
}

function passed(code: Verified, slot: SlotId, op: Operation): SlotId | null {
    if (is<Copy>(op)) return input(code, op.place, slot) ? op.result : null;
    if (is<Move>(op)) return input(code, op.place, slot) ? op.result : null;
    if (is<Borrow>(op)) return op.access.read() && input(code, op.place, slot) ? op.result : null;
    if (!is<Write>(op) || !is<Id<Slot>>(op.value) || !op.value.same(slot)) return null;
    return wholeSlot(code.body, op.place);
}

function found(code: Verified, slot: SlotId, op: Operation): boolean {
    if (!is<Call>(op) || op.inputs.count !== 1) return false;
    const target = op.target;
    if (!is<BuiltInTarget>(target) || !target.operation.same(builtFound)) return false;
    const value = code.body.taken(code.body.at(op.inputs, 0));
    return is<Id<Slot>>(value) && value.same(slot);
}

function position(program: Program, code: Verified, slot: SlotId, op: Operation): boolean {
    if (!is<Test>(op) || op.shape !== null || op.arms.count !== 1 || !input(code, op.place, slot)) return false;
    const kind = program.types.kind(code.body.at(op.arms, 0));
    return kind.same(kindAbsence) || kind.same(kindPosition);
}

function search(op: Operation): SlotId | null {
    if (is<Find>(op)) return op.fails || op.misses ? null : op.result;
    if (!is<Call>(op) || op.inputs.count !== 2) return null;
    const target = op.target;
    if (!is<BuiltInTarget>(target)) return null;
    return target.operation.same(builtFind) || target.operation.same(builtFindLast) ? op.result : null;
}

export function observedPresence(program: Program, code: Verified, access: SlotAccess, id: OperationId): OperationId | null {
    if (!code.reached(id)) return null;
    const first = code.body.row(id).operation;
    const start = search(first);
    if (start === null) return null;
    const type = code.body.slot(start).type;
    let slot: SlotId = start;
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const next = access.observer(slot);
        if (next === null || !code.reached(next)) return null;
        const op = code.body.row(next).operation;
        if (is<Find>(first) ? found(code, slot, op) : position(program, code, slot, op)) return next;
        const result = passed(code, slot, op);
        if (result === null || !code.body.slot(result).type.same(type)) return null;
        slot = result;
    }
    return null;
}
