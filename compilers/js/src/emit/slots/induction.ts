import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { wholeSlot } from "@core/bodies/fillers";
import { Arithmetic } from "@core/operations/compute";
import { type Loop, Scope } from "@core/operations/control";
import type { OperationRow } from "@core/operations/operation";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import { type Place, type PlaceId, TargetStep } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import type { NumericDomain } from "@names/declarations/standard";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { opAdd } from "@syntax/tokens/operators";
import type { Source } from "../frame/source.js";

// Flatten lexical blocks only. A choice, a nested loop or an exception
// boundary remains a single instruction and cannot match a straight fill.
export function scan(source: Source, block: Block, result: mut<IdList<OperationRow>>): void {
    const body: borrow<Body> = source.code.body;
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const id = body.operation(block, i);
        const op = body.row(id).operation;
        if (is<Scope>(op)) {
            scan(source, op.body, result);
        } else {
            result.append(id);
        }
    }
}

export function direct(source: Source, place: PlaceId, owner: SlotId): boolean {
    const slot = wholeSlot(source.code.body, place);
    if (slot !== null) {
        return slot.same(owner);
    }
    const row = source.place(place);
    const root = row.root;
    if (!is<Id<Slot>>(root) || row.steps.count !== 1) {
        return false;
    }
    if (!is<TargetStep>(source.code.body.step(source.code.body.at(row.steps, 0)))) {
        return false;
    }
    const original = source.named(root);
    if (original === null) {
        return false;
    }
    const base = wholeSlot(source.code.body, original);
    return base !== null && base.same(owner);
}

export function unitAdvance(source: Source, loop: Loop, index: SlotId, domain: NumericDomain): boolean {
    const rows: borrow<Body> = source.code.body;
    let step = new IdList<OperationRow>();
    scan(source, loop.step, step);
    if (step.count() !== 4) {
        return false;
    }
    const loan = rows.row(step.at(0)).operation;
    const get = rows.row(step.at(1)).operation;
    const add = rows.row(step.at(2)).operation;
    const put = rows.row(step.at(3)).operation;
    if (
        !is<Borrow>(loan) ||
        !direct(source, loan.place, index) ||
        !is<Copy>(get) ||
        !direct(source, get.place, index)
    ) {
        return false;
    }
    if (!is<Arithmetic>(add) || !add.operator.same(opAdd) || add.fails || !add.domain.same(domain)) {
        return false;
    }
    const previous = add.left;
    const by = add.right;
    if (!is<Id<Place>>(previous) || !direct(source, previous, get.result) || !is<Id<Constant>>(by)) {
        return false;
    }
    const one = source.program.value(by);
    if (!is<ScalarConstant>(one) || one.value.bits.word3 !== 1) {
        return false;
    }
    if (!is<Write>(put) || !direct(source, put.place, index)) {
        return false;
    }
    const value = put.value;
    return is<Id<Slot>>(value) && value.same(add.result);
}
