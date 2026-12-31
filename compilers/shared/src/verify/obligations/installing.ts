import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { noMembers } from "../../base/identity/sets.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Borrow } from "../../core/operations/transfer.js";
import { ArmStep, TargetStep } from "../../core/storage/place.js";
import { isTemporary, Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region } from "../../flow/regions.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { Ledger } from "../places/access.js";
import { by, granted, type Reach, Reached } from "../state/entries.js";
import { Cells, loanCells } from "../state/inside.js";
import { settled } from "../places/origins.js";
import { type Lending, noSupport, type SupportId } from "../state/supports.js";

// One place that gets a value. If it is exact, the value replaces what was there.
class Goal implements ImplicitlyCopyable {
    readonly at: Reached;
    readonly exact: boolean;

    constructor(at: Reached, exact: boolean) {
        this.at = at;
        this.exact = exact;
    }
}

// A write into a filled loan goes through the loan, so this one installs the first loan.
export function fresh(ledger: mut<Ledger>, held: Lending, reach: Reach): void {
    let cells = new IdList<Region>();
    for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
        cells.clear();
        loanCells(ledger.storage, rowAt(reach.ends, position).region, cells);
        for (let next: uint32 = 0; next < cells.count(); next += 1) {
            const support = ledger.supportOf(held, cells.at(next));
            if (ledger.supports.entryCount(support) !== 0) {
                throw new Error("A loan is installed twice");
            }
        }
    }
}

// A loan of a union payload goes through the temporary holding the
// selected arm. Each grant keeps its own region as the diagnostic key.
export function reborrow(ledger: mut<Ledger>, held: Lending, row: Borrow, operation: OperationId): void {
    const place = ledger.body.rows.places.at(row.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count < 2) {
        return;
    }
    const slot = ledger.body.rows.slots.at(root);
    if (!isTemporary(slot) || slot.content.owned()) {
        return;
    }
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = ledger.body.rows.steps.at(ledger.body.rows.pool.at(place.steps, i));
        if (i === 0 ? !is<TargetStep>(step) : !is<ArmStep>(step)) {
            return;
        }
    }
    const source = ledger.storage.ofSlot(root).at(0);
    const support = ledger.supportOf(held, source);
    const cell = ledger.storage.ofSlot(row.result).at(0);
    for (let i: uint32 = 0; i < ledger.supports.entryCount(support); i += 1) {
        const parent = ledger.supports.entryAt(support, i);
        ledger.makers.inherit(cell, parent.changed(granted(operation)), source, parent);
    }
}

// The arms of a choice store different loans in one temporary. The operation has made the value in the slot.
export function chosen(
    ledger: mut<Ledger>,
    loans: List<SupportId>,
    reach: Reach,
    value: SlotId,
    filler: OperationId,
): void {
    if (!reach.direct() || rowCount(reach.ends) !== 1) {
        return;
    }
    const region = rowAt(reach.ends, 0).region;
    if (ledger.storage.loose(region)) {
        return;
    }
    if (ledger.body.rows.slots.at(ledger.rootOf(region)).name !== null) {
        return;
    }
    const cells = ledger.storage.all(region, reach.type, reach.content.owned());
    const sources = ledger.storage.ofSlot(value);
    for (let position: uint32 = 0; position < rowCount(loans); position += 1) {
        ledger.makers.made(ledger.supports, cells.at(position), rowAt(loans, position), sources.at(position), filler);
    }
}

// The value goes to each of the places.
export function install(ledger: mut<Ledger>, held: mut<Lending>, loans: List<SupportId>, reach: Reach): void {
    const only = rowCount(reach.ends) === 1;
    for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
        const end = rowAt(reach.ends, position);
        if (ledger.storage.loose(end.region)) {
            scatter(ledger, held, loans, end, reach);
            continue;
        }
        const cells = ledger.storage.all(end.region, reach.type, reach.content.owned());
        const exact = only && ledger.storage.exact(end.region);
        put(ledger, held, loans, cells, new Goal(end, exact));
    }
}

// The value goes to the slot of a result.
export function fill(
    ledger: mut<Ledger>,
    held: mut<Lending>,
    loans: List<SupportId>,
    result: SlotId,
    cells: mut<IdList<Region>>,
): void {
    const region = ledger.storage.slot(result);
    const row = ledger.body.rows.slots.at(result);
    cells.clear();
    ledger.storage.gather(region, row.type, row.content.owned(), cells);
    put(ledger, held, loans, cells, new Goal(new Reached(region, by(noMembers<Region>())), true));
}

// Every loan of the value can be in every cell of a place that is not known. Nothing is gone there.
function scatter(ledger: mut<Ledger>, held: mut<Lending>, loans: List<SupportId>, at: Reached, reach: Reach): void {
    let all = noSupport();
    for (let position: uint32 = 0; position < rowCount(loans); position += 1) {
        all = ledger.supports.union(all, rowAt(loans, position));
    }
    const support = settled(ledger, all, at);
    const cells = new Cells(ledger.storage, at.region, reach.type, reach.content.owned());
    if (cells.count(0) === 0 && ledger.supports.entryCount(support) !== 0 && !ledger.storage.stays(at.region)) {
        throw new Error("A loan has no cell in this place");
    }
    for (let next: uint32 = 0; next < cells.count(0); next += 1) {
        const before = ledger.supportOf(held, cells.at(0, next));
        const both = ledger.supports.union(before, support);
        ledger.store(held, cells.at(0, next), both);
    }
}

// Several positions can have the same cell. They follow each other.
function put(ledger: mut<Ledger>, held: mut<Lending>, loans: List<SupportId>, cells: IdList<Region>, goal: Goal): void {
    for (let position: uint32 = 0; position < cells.count(); position += 1) {
        const cell = cells.at(position);
        // Field admission has already proved independence. A list operation
        // can only supply a pool, including loans of unrelated elements.
        const known =
            position < rowCount(loans) && !ledger.storage.noSource(cell) ? rowAt(loans, position) : noSupport();
        const support = settled(ledger, known, goal.at);
        const again = position !== 0 && cells.at(position - 1).same(cell);
        if (goal.exact && !again) {
            ledger.store(held, cell, support);
            continue;
        }
        const before = ledger.supportOf(held, cell);
        const both = ledger.supports.union(before, support);
        ledger.store(held, cell, both);
    }
}
