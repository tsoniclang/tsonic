import { IdList } from "../base/id-list.js";
import type { SetId } from "../base/id-sets.js";
import { CaptureSlot, type Slot, type SlotId } from "../core/slot.js";
import type { Region, RegionId } from "../flow/regions.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Ledger, Reach } from "./access.js";
import { Entry, type Reached, Way } from "./entries.js";
import { type Cells, loanCells } from "./inside.js";
import { type Lending, noSupport, type SupportId } from "./supports.js";

// The declared origin of a position of the result.
class Allowed implements ImplicitlyCopyable {
    readonly cell: RegionId;
    readonly region: RegionId;

    constructor(cell: RegionId, region: RegionId) {
        this.cell = cell;
        this.region = region;
    }
}

// What a written value may depend on.
export class Origins {
    // Those of the slot in `result`. Null until somebody has asked.
    private own: List<Allowed> | null;
    private result: SlotId | null;

    constructor() {
        this.own = null;
        this.result = null;
    }

    // Whether the entry can come into this cell of the place.
    private fine(ledger: mut<Ledger>, call: Installation, place: Reached, cell: RegionId): boolean {
        const entry: Entry = call.entry;
        // Nobody outside of this body knows that a release uses the loan.
        if (entry.access.cleans && (call.returned || outlives(ledger, cell))) return false;
        return call.returned ? this.promised(ledger, cell, entry) : fits(ledger, call, place, cell, entry);
    }

    // The same for all cells in which this loan of the value can be.
    admits(ledger: mut<Ledger>, call: Installation, place: Reached, cells: Cells, position: uint32): Admission {
        let result = admissionFits;
        for (let next: uint32 = 0; next < cells.count(position); next += 1) {
            const cell = cells.at(position, next);
            if (this.fine(ledger, call, place, cell)) continue;
            if (call.returned || !outlives(ledger, cell)) return admissionNever;
            result = admissionIndependent;
        }
        return result;
    }

    private promised(ledger: Ledger, cell: RegionId, entry: Entry): boolean {
        if (this.own === null) return false;
        for (let position: uint32 = 0; position < rowCount(this.own); position += 1) {
            const row = rowAt(this.own, position);
            if (row.cell.same(cell) && ledger.storage.regions.behind(entry.region, row.region)) return true;
        }
        return false;
    }

    prepare(this: mut<Origins>, ledger: mut<Ledger>, result: SlotId): void {
        const before = this.result;
        if (before !== null && before.same(result)) return;
        let rows = createList<Allowed>();
        const slot: Slot = ledger.body.rows.slots.at(result);
        const base = ledger.storage.slot(result);
        for (let position: uint32 = 0; position < ledger.evidence.ownPromiseCount(); position += 1) {
            const row = ledger.evidence.ownPromise(position);
            const cell = slot.content.owned() ? ledger.storage.position(base, slot.type, row.result) : ledger.storage.cell(base);
            const input = ledger.body.rows.pool.at(ledger.body.inputs, row.input);
            const region = provided(ledger, input, row.source);
            appendRow(rows, new Allowed(cell, region));
        }
        this.own = move(rows);
        this.result = result;
    }
}

// What the caller has provided behind an input.
function provided(ledger: mut<Ledger>, input: SlotId, source: uint32 | null): RegionId {
    const slot: Slot = ledger.body.rows.slots.at(input);
    const base = ledger.storage.slot(input);
    if (slot.content.owned()) {
        const cell = source === null ? base : ledger.storage.position(base, slot.type, source);
        return ledger.storage.target(cell);
    }
    const own = ledger.storage.cell(base);
    const value = ledger.storage.target(own);
    ledger.storage.typed(value, slot.type);
    if (source === null) return value;
    const cell = ledger.storage.position(value, slot.type, source);
    return ledger.storage.target(cell);
}

// Whether a loan can come into a place: as it is, if the caller promises that there is none, or not at all.
export class Admission implements ImplicitlyCopyable {
    private readonly rank: uint32;

    constructor(rank: uint32) { this.rank = rank; }

    same(other: Admission): boolean { return this.rank === other.rank; }
}

export const admissionFits = new Admission(0);
export const admissionIndependent = new Admission(1);
export const admissionNever = new Admission(2);

// A loan on its way into a place.
export class Installation implements ImplicitlyCopyable {
    readonly entry: Entry;
    readonly returned: boolean;
    // No loan leads to the place.
    readonly direct: boolean;

    constructor(entry: Entry, returned: boolean, direct: boolean) {
        this.entry = entry;
        this.returned = returned;
        this.direct = direct;
    }
}

// Whether the place is there after the body: behind a loan, or a capture that the closure owns.
function outlives(ledger: Ledger, cell: RegionId): boolean {
    return ledger.storage.behind(cell) || is<CaptureSlot>(ledger.body.rows.slots.at(ledger.rootOf(cell)).role);
}

function fits(ledger: mut<Ledger>, call: Installation, place: Reached, cell: RegionId, entry: Entry): boolean {
    if (!outlives(ledger, cell)) {
        if (ledger.storage.regions.overlaps(entry.region, place.region)) return false;
        return !call.direct || !made(ledger, entry.way.through, place.region);
    }
    const before = ledger.storage.target(cell);
    if (!ledger.storage.regions.within(entry.region, before)) return false;
    // A loan of this body ends before the caller can use the place again.
    for (let position: uint32 = 0; position < ledger.supports.cells.count(entry.way.through); position += 1) {
        const other = ledger.supports.cells.at(entry.way.through, position);
        if (ledger.storage.given(ledger.storage.regions.at(other).root)) continue;
        if (!ledger.supports.cells.contains(place.way.through, other)) return false;
    }
    return true;
}

// Whether one of the cells is in this place.
function made(ledger: Ledger, cells: SetId<Region>, region: RegionId): boolean {
    for (let position: uint32 = 0; position < ledger.supports.cells.count(cells); position += 1) {
        if (ledger.storage.regions.overlaps(ledger.supports.cells.at(cells, position), region)) return true;
    }
    return false;
}

// The same loans in a place whose old value is gone: they were not made through it any more.
export function settled(ledger: mut<Ledger>, support: SupportId, place: Reached): SupportId {
    const count = ledger.supports.entryCount(support);
    let result = noSupport();
    for (let position: uint32 = 0; position < count; position += 1) {
        const entry = ledger.supports.entryAt(support, position);
        const through = kept(ledger, entry.way.through, place);
        const needs = kept(ledger, entry.way.needs, place);
        result = ledger.supports.withEntry(result, new Entry(entry.region, entry.access, new Way(through, needs, entry.way.view)));
    }
    return result;
}

function kept(ledger: mut<Ledger>, cells: SetId<Region>, place: Reached): SetId<Region> {
    // The old value is still there if nobody knows which place it is.
    const loose = ledger.storage.loose(place.region);
    let result = new IdList<Region>();
    for (let position: uint32 = 0; position < ledger.supports.cells.count(cells); position += 1) {
        const cell = ledger.supports.cells.at(cells, position);
        const gone = ledger.supports.cells.contains(place.way.through, cell) || (!loose && ledger.storage.regions.overlaps(cell, place.region));
        if (!gone) result.append(cell);
    }
    return ledger.supports.cells.intern(result);
}

// A write into a filled loan goes through the loan, so this one installs the first loan.
export function fresh(ledger: mut<Ledger>, held: Lending, reach: Reach): void {
    for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
        const cells = loanCells(ledger.storage, rowAt(reach.ends, position).region);
        for (let next: uint32 = 0; next < cells.count(); next += 1) {
            const support = ledger.supportOf(held, cells.at(next));
            if (ledger.supports.entryCount(support) !== 0) throw new Error("A loan is installed twice");
        }
    }
}

// The arms of a choice store different loans in one temporary.
export function chosen(ledger: mut<Ledger>, reach: Reach, value: SlotId, loans: List<SupportId>): void {
    const by = ledger.scopes.filler(value);
    if (by === null || !reach.direct() || rowCount(reach.ends) !== 1) return;
    const region = rowAt(reach.ends, 0).region;
    if (ledger.storage.loose(region) || ledger.body.rows.slots.at(ledger.rootOf(region)).name !== null) return;
    const cells = ledger.storage.all(region, reach.type, reach.content.owned());
    const sources = ledger.storage.ofSlot(value);
    for (let position: uint32 = 0; position < rowCount(loans); position += 1) {
        ledger.makers.made(ledger.supports, cells.at(position), rowAt(loans, position), sources.at(position), by);
    }
}
