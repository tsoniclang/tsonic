import { offsets } from "./offsets.js";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { ArrayBuild } from "@core/operations/build";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import type { Operation, OperationRow } from "@core/operations/operation";
import { type Place, TargetStep, type PlaceId } from "@core/storage/place";
import { InputSlot, SlotUse, constantSlot, isTemporary, localSlot, type Slot } from "@core/storage/slot";
import { type borrow, is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { builtAdd, builtJoin } from "@types/builtins/operations";
import { kindString } from "@types/domains/domains";

function root(code: Verified, id: PlaceId): Id<Slot> | null {
    const path: borrow<Place> = code.body.rows.places.at(id);
    const slot = path.root;
    if (!is<Id<Slot>>(slot) || path.steps.count !== 0) return null;
    const role = code.body.rows.slots.at(slot).role;
    return is<SlotUse>(role) && (role.same(localSlot) || role.same(constantSlot)) ? slot : null;
}

function temporary(code: Verified, counts: Uint32Vector, slot: Id<Slot>): boolean {
    return counts.at(slot.position) === 1 && isTemporary(code.body.rows.slots.at(slot));
}

export function textParameter(program: Program, code: Verified, copy: Copy): boolean {
    const source: borrow<Place> = code.body.rows.places.at(copy.place);
    const input = source.root;
    if (copy.written || !is<Id<Slot>>(input) || source.steps.count !== 1) return false;
    if (!is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(source.steps, 0)))) return false;
    const slot: borrow<Slot> = code.body.rows.slots.at(input);
    return is<InputSlot>(slot.role) && slot.content.read() && program.types.kind(slot.type).same(kindString);
}

// Each position records its defining operation plus one. A second assignment
// to a local invalidates it, including an assignment in a different branch.
function definitions(code: Verified): Uint32Vector {
    let result = zeros(code.body.rows.slots.count());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (is<Write>(op)) {
            const slot = root(code, op.place);
            if (slot !== null) {
                const next: uint32 = result.at(slot.position) === 0 ? id.position + 1 : 0xffff_ffff;
                result.replace(slot.position, next);
            }
        } else if (is<Call>(op)) {
            const slot = op.result;
            if (slot !== null) result.replace(slot.position, id.position + 1);
        } else if (is<Borrow>(op)) result.replace(op.result.position, id.position + 1);
        else if (is<Copy>(op)) result.replace(op.result.position, id.position + 1);
        else if (is<ArrayBuild>(op)) result.replace(op.result.position, id.position + 1);
    }
    return move(result);
}

function initial(code: Verified, counts: Uint32Vector, defs: Uint32Vector, list: Id<Slot>): Id<Slot> | null {
    const at = defs.at(list.position);
    if (at === 0 || at === 0xffff_ffff) return null;
    const write: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(at - 1)).operation;
    if (!is<Write>(write)) return null;
    const source = write.value;
    if (!is<Id<Slot>>(source) || !temporary(code, counts, source) || defs.at(source.position) === 0) return null;
    const build: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(defs.at(source.position) - 1)).operation;
    return is<ArrayBuild>(build) && build.elements.count === 0 ? source : null;
}

// Two uses of the list itself, each through a single-use loan. The number
// of dynamic iterations does not affect the lifetime of a read input.
export function localViews(program: Program, code: Verified, counts: Uint32Vector, hasJoin: boolean, cuts: boolean): Uint32Vector {
    const defs = definitions(code);
    let joins = zeros(counts.count());
    let result = zeros(counts.count());
    if (cuts) offsets(code, defs, counts, result);
    if (!hasJoin) return move(result);
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
            if (!is<Call>(op) || op.inputs.count !== 2) continue;
            const target = op.target;
            if (!is<BuiltInTarget>(target) || !target.operation.same(pass === 0 ? builtJoin : builtAdd)) continue;
            const receiver = code.body.rows.taken.at(code.body.rows.pool.at(op.inputs, 0));
            if (!is<Id<Slot>>(receiver) || !temporary(code, counts, receiver) || defs.at(receiver.position) === 0) continue;
            const loan: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(defs.at(receiver.position) - 1)).operation;
            if (!is<Borrow>(loan)) continue;
            const list = root(code, loan.place);
            if (list === null || counts.at(list.position) !== 2) continue;
            if (pass === 0) { joins.replace(list.position, receiver.position + 1); continue; }
            const join = joins.at(list.position);
            if (join === 0) continue;
            const item = code.body.rows.taken.at(code.body.rows.pool.at(op.inputs, 1));
            if (!is<Id<Slot>>(item) || !temporary(code, counts, item) || defs.at(item.position) === 0) continue;
            const copy: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(defs.at(item.position) - 1)).operation;
            if (!is<Copy>(copy) || !textParameter(program, code, copy)) continue;
            const empty = initial(code, counts, defs, list);
            if (empty === null) continue;
            result.replace(empty.position, 1);
            result.replace(list.position, 1);
            result.replace(receiver.position, 1);
            result.replace(join - 1, 1);
            result.replace(item.position, 1);
        }
    }
    return move(result);
}
