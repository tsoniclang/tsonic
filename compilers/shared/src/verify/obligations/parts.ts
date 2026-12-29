import { noMembers } from "../../base/identity/sets.js";
import { partSlots } from "../../core/bodies/inputs.js";
import { type Parts, partsOf, Unpack, type UnpackList } from "../../core/operations/parts.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import type { Region } from "../../flow/regions.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, type List, rowAt } from "../../platform/list.js";
import type { Ledger } from "../places/access.js";
import { by, Reached } from "../state/entries.js";
import { settled } from "../places/origins.js";
import { type Lending, noSupport, type SupportId } from "../state/supports.js";

// The loans in each field go to the slot of the field. A field that is a loan itself has no owner to give away.
function divided(ledger: mut<Ledger>, held: Lending, value: SlotId, row: Unpack, loans: mut<List<SupportId>>): void {
    const slot: Slot = ledger.body.rows.slots.at(value);
    if (ledger.evidence.fieldCount(slot.type) !== row.parts.count) {
        throw new Error("A value is taken apart with other fields");
    }
    const whole = ledger.storage.slot(value);
    for (let position: uint32 = 0; position < row.parts.count; position += 1) {
        const field = ledger.evidence.field(slot.type, position);
        const owns = field.content.owned();
        const into = ledger.body.rows.slots.at(ledger.body.rows.pool.at(row.parts, position));
        if (!field.content.same(into.content)) {
            if (!owns && into.content.owned()) {
                throw new Error("An owner cannot take a loan as a field");
            }
            throw new Error("A part slot has a different passing mode from its field");
        }
        const part = ledger.storage.field(whole, position, field.type, owns);
        const cells = ledger.storage.all(part, field.type, owns);
        for (let next: uint32 = 0; next < cells.count(); next += 1) {
            appendRow(loans, ledger.supportOf(held, cells.at(next)));
        }
    }
}

// The loans in the slots that the operation fills: those of each slot in the order of its loan positions. An array or a list
// does not tell the loans of its elements apart, so each slot can have all of them.
export function shares(
    ledger: mut<Ledger>,
    held: Lending,
    row: Unpack | UnpackList,
    loans: mut<List<SupportId>>,
): void {
    const value = partsOf(row);
    if (is<Unpack>(row)) {
        divided(ledger, held, value, row, loans);
        return;
    }
    let all = noSupport();
    const cells = ledger.storage.ofSlot(value);
    for (let position: uint32 = 0; position < cells.count(); position += 1) {
        const support = ledger.supportOf(held, cells.at(position));
        all = ledger.supports.union(all, support);
    }
    const slots = partSlots(ledger.body.rows, row);
    for (let position: uint32 = 0; position < slots.count(); position += 1) {
        const count = ledger.storage.ofSlot(slots.at(position)).count();
        for (let next: uint32 = 0; next < count; next += 1) {
            appendRow(loans, all);
        }
    }
}

// Gives them to the slots. Loan positions with one cell follow each other.
export function divide(ledger: mut<Ledger>, held: mut<Lending>, row: Parts, loans: List<SupportId>): void {
    const slots = partSlots(ledger.body.rows, row);
    let next: uint32 = 0;
    for (let position: uint32 = 0; position < slots.count(); position += 1) {
        const slot = slots.at(position);
        const at = new Reached(ledger.storage.slot(slot), by(noMembers<Region>()));
        const cells = ledger.storage.ofSlot(slot);
        for (let loan: uint32 = 0; loan < cells.count(); loan += 1) {
            const cell = cells.at(loan);
            const support = settled(ledger, rowAt(loans, next), at);
            next += 1;
            const before = loan !== 0 && cells.at(loan - 1).same(cell) ? ledger.supportOf(held, cell) : noSupport();
            const all = ledger.supports.union(before, support);
            ledger.store(held, cell, all);
        }
    }
}
