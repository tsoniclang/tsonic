import { IdList } from "../../base/identity/list.js";
import type { SetId } from "../../base/identity/sets.js";
import { CaptureSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { internal } from "./overlap.js";
import type { Ledger } from "./access.js";
import { Entry, type Reached, Way } from "../state/entries.js";
import type { Cells } from "../state/inside.js";
import { noSupport, type SupportId } from "../state/supports.js";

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
    // The promises of the result slot, in declaration order.
    private own: List<Allowed>;
    private result: SlotId | null;

    constructor() {
        this.own = createList<Allowed>();
        this.result = null;
    }

    // Whether the entry can come into this cell of the place.
    private fine(ledger: mut<Ledger>, call: Installation, place: Reached, cell: RegionId): boolean {
        const entry: Entry = call.entry;
        // Nobody outside of this body knows that a release uses the loan.
        if (entry.access.cleans && (call.returned || outlives(ledger, cell))) {
            return false;
        }
        return call.returned ? this.promised(ledger, cell, entry) : fits(ledger, call, place, cell, entry);
    }

    // The same for all cells in which this loan of the value can be.
    admits(ledger: mut<Ledger>, call: Installation, place: Reached, cells: Cells, position: uint32): Admission {
        if (ledger.storage.noSource(place.region)) {
            return admissionIndependent;
        }
        if (!call.returned && borrowedFromDestination(ledger, place.region, call.entry)) {
            return admissionNever;
        }
        if (internal(ledger.storage, place.region, call.entry.region)) {
            // Replacement itself ends an overlapping origin. A disjoint
            // sibling survives the write but would move with the holder.
            if (ledger.storage.regions.overlaps(place.region, call.entry.region)) {
                return admissionNever;
            }
            return admissionInternal;
        }
        let result = admissionFits;
        for (let next: uint32 = 0; next < cells.count(position); next += 1) {
            const cell = cells.at(position, next);
            if (ledger.storage.noSource(cell)) {
                result = admissionIndependent;
                continue;
            }
            if (this.fine(ledger, call, place, cell)) {
                continue;
            }
            if (call.returned || !outlives(ledger, cell)) {
                return admissionNever;
            }
            result = admissionIndependent;
        }
        return result;
    }

    private promised(ledger: Ledger, cell: RegionId, entry: Entry): boolean {
        for (let position: uint32 = 0; position < rowCount(this.own); position += 1) {
            const row = rowAt(this.own, position);
            if (row.cell.same(cell) && ledger.storage.regions.behind(entry.region, row.region)) {
                return true;
            }
        }
        return false;
    }

    prepare(this: mut<Origins>, ledger: mut<Ledger>, result: SlotId): void {
        const before = this.result;
        if (before !== null) {
            if (before.same(result)) {
                return;
            }
            this.own = createList<Allowed>();
        }
        const slot: Slot = ledger.body.rows.slots.at(result);
        const base = ledger.storage.slot(result);
        for (let position: uint32 = 0; position < ledger.evidence.ownPromiseCount(); position += 1) {
            const row = ledger.evidence.ownPromise(position);
            const cell = slot.content.owned()
                ? ledger.storage.position(base, slot.type, row.result)
                : ledger.storage.cell(base);
            const input = ledger.body.rows.pool.at(ledger.body.inputs, row.input);
            const region = provided(ledger, input, row.source);
            appendRow(this.own, new Allowed(cell, region));
        }
        this.result = result;
    }
}

// What the caller has provided behind an input.
function provided(ledger: mut<Ledger>, input: SlotId, source: uint32 | null): RegionId {
    const slot: Slot = ledger.body.rows.slots.at(input);
    let value = ledger.storage.slot(input);
    if (!slot.content.owned()) {
        const own = ledger.storage.cell(value);
        value = ledger.storage.target(own);
        ledger.storage.typed(value, slot.type);
    }
    // An owned input supplies only a loan carried at a position within it.
    if (source === null) {
        return value;
    }
    const cell = ledger.storage.position(value, slot.type, source);
    return ledger.storage.target(cell);
}

// Whether a loan can come into a place: as it is, if the caller promises that there is none, or not at all.
export class Admission implements ImplicitlyCopyable {
    private readonly rank: uint32;

    constructor(rank: uint32) {
        this.rank = rank;
    }

    same(other: Admission): boolean {
        return this.rank === other.rank;
    }
}

export const admissionFits = new Admission(0);
export const admissionIndependent = new Admission(1);
const admissionNever = new Admission(2);
export const admissionInternal = new Admission(3);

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

function borrowedFromDestination(ledger: Ledger, region: RegionId, entry: Entry): boolean {
    const owner = ledger.storage.container(region);
    if (owner === null) {
        return false;
    }
    const origin = ledger.storage.container(entry.region);
    if (origin !== null && owner.same(origin)) {
        return true;
    }
    const through = entry.way.through;
    for (let i: uint32 = 0; i < ledger.supports.cells.count(through); i += 1) {
        const cell = ledger.supports.cells.at(through, i);
        const parent = ledger.storage.container(cell);
        if (parent !== null && owner.same(parent)) {
            return true;
        }
    }
    return false;
}

// Whether the place is there after the body: behind a loan, or a capture that the closure owns.
function outlives(ledger: Ledger, cell: RegionId): boolean {
    return ledger.storage.behind(cell) || is<CaptureSlot>(ledger.body.rows.slots.at(ledger.rootOf(cell)).role);
}

function fits(ledger: mut<Ledger>, call: Installation, place: Reached, cell: RegionId, entry: Entry): boolean {
    if (!outlives(ledger, cell)) {
        if (ledger.storage.regions.overlaps(entry.region, place.region)) {
            return false;
        }
        return !call.direct || !made(ledger, entry.way.through, place.region);
    }
    const before = ledger.storage.target(cell);
    if (!ledger.storage.regions.within(entry.region, before)) {
        return false;
    }
    // A loan of this body ends before the caller can use the place again.
    for (let position: uint32 = 0; position < ledger.supports.cells.count(entry.way.through); position += 1) {
        const other = ledger.supports.cells.at(entry.way.through, position);
        if (ledger.storage.given(ledger.storage.regions.at(other).root)) {
            continue;
        }
        if (!ledger.supports.cells.contains(place.way.through, other)) {
            return false;
        }
    }
    return true;
}

// Whether one of the cells is in this place.
function made(ledger: Ledger, cells: SetId<Region>, region: RegionId): boolean {
    for (let position: uint32 = 0; position < ledger.supports.cells.count(cells); position += 1) {
        if (ledger.storage.regions.overlaps(ledger.supports.cells.at(cells, position), region)) {
            return true;
        }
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
        result = ledger.supports.withEntry(
            result,
            new Entry(
                entry.region,
                entry.access,
                new Way(through, needs, entry.way.view, entry.way.extent, entry.way.readBacking),
                entry.status,
            ),
        );
    }
    return result;
}

function kept(ledger: mut<Ledger>, cells: SetId<Region>, place: Reached): SetId<Region> {
    // The old value is still there if nobody knows which place it is.
    const loose = ledger.storage.loose(place.region);
    let result = new IdList<Region>();
    for (let position: uint32 = 0; position < ledger.supports.cells.count(cells); position += 1) {
        const cell = ledger.supports.cells.at(cells, position);
        const gone =
            ledger.supports.cells.contains(place.way.through, cell) ||
            (!loose && ledger.storage.regions.overlaps(cell, place.region));
        if (!gone) {
            result.append(cell);
        }
    }
    return ledger.supports.cells.intern(result);
}
