import { IdList } from "../base/id-list.js";
import type { SetId } from "../base/id-sets.js";
import { CaptureSlot, type Slot, type SlotId } from "../core/slot.js";
import type { Region, RegionId } from "../flow/regions.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Ledger } from "./access.js";
import { Entry, type Reached, Way } from "./entries.js";
import { noSupport, type SupportId } from "./supports.js";
import { type Cells } from "./inside.js";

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

    // The first entry of a loan that must not come into this cell of the place. Null if there is none.
    private refused(this: mut<Origins>, ledger: mut<Ledger>, call: Installation, place: Reached, cell: RegionId): Entry | null {
        for (let position: uint32 = 0; position < ledger.supports.entryCount(call.support); position += 1) {
            const entry = ledger.supports.entryAt(call.support, position);
            // Nobody outside of this body knows that a release uses the loan.
            if (entry.access.cleans && (call.returned || outlives(ledger, cell))) return entry;
            if (call.returned ? !this.promised(ledger, cell, entry) : !fits(ledger, call, place, cell, entry)) return entry;
        }
        return null;
    }

    // The same for all cells in which this loan of the value can be.
    unfit(this: mut<Origins>, ledger: mut<Ledger>, call: Installation, place: Reached, cells: Cells, position: uint32): Entry | null {
        for (let next: uint32 = 0; next < cells.count(position); next += 1) {
            const entry = this.refused(ledger, call, place, cells.at(position, next));
            if (entry !== null) return entry;
        }
        return null;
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
            const target = row.result;
            const cell = target === null ? ledger.storage.cell(base) : ledger.storage.position(base, slot.type, target);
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

// A loan on its way into a place.
export class Installation implements ImplicitlyCopyable {
    readonly support: SupportId;
    readonly returned: boolean;
    // No loan leads to the place.
    readonly direct: boolean;

    constructor(support: SupportId, returned: boolean, direct: boolean) {
        this.support = support;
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
