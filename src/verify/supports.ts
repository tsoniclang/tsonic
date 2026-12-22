import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { type IdSet, IdSets, noMembers, type SetId } from "../base/id-sets.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { OperationRow } from "../core/operation.js";
import type { Region, RegionId } from "../flow/regions.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";

// One thing that a loan depends on. The loan was made through the loans in these cells.
export class Entry implements ImplicitlyCopyable {
    readonly region: RegionId;
    readonly changes: boolean;
    // It holds the place and does not read what is inside.
    readonly pins: boolean;
    // A closure holds the loan, and its release uses it.
    readonly cleans: boolean;
    readonly through: SetId<Region>;

    constructor(region: RegionId, changes: boolean, pins: boolean, cleans: boolean, through: SetId<Region>) {
        this.region = region;
        this.changes = changes;
        this.pins = pins;
        this.cleans = cleans;
        this.through = through;
    }
}

// What is known about the loan in a cell. It cannot be used any more if an operation has broken it.
export class Support implements ImplicitlyCopyable {
    readonly entries: SetId<Entry>;
    readonly breaks: SetId<OperationRow>;

    constructor(entries: SetId<Entry>, breaks: SetId<OperationRow>) {
        this.entries = entries;
        this.breaks = breaks;
    }

    broken(): boolean { return !this.breaks.same(noMembers<OperationRow>()); }
}

export type SupportId = Id<Support>;

// The cell holds no loan.
export function noSupport(): SupportId { return new Id<Support>(0); }

// Everything is stored once, so equal supports have the same id.
export class Supports {
    cells: IdSets<Region>;
    entries: IdSets<Entry>;
    operations: IdSets<OperationRow>;
    private entryRows: Arena<Entry>;
    private reading: PairIndex;
    private changing: PairIndex;
    private pinning: PairIndex;
    private rows: Arena<Support>;
    private known: PairIndex;
    // For each support one more than the set of all loans through which it was made, or zero.
    private ways: Uint32Vector;
    // While entries are put together: one more than the position of the entry for a region and an access, or zero.
    private places: Uint32Vector;

    constructor() {
        this.cells = new IdSets<Region>();
        this.entries = new IdSets<Entry>();
        this.operations = new IdSets<OperationRow>();
        this.entryRows = new Arena<Entry>();
        this.reading = new PairIndex();
        this.changing = new PairIndex();
        this.pinning = new PairIndex();
        this.rows = new Arena<Support>();
        this.known = new PairIndex();
        this.ways = new Uint32Vector(0xffff_ffff);
        this.places = new Uint32Vector(0xffff_ffff);
        this.known.insert(0, 0, 0);
        this.rows.add(new Support(noMembers<Entry>(), noMembers<OperationRow>()));
    }

    at(id: SupportId): Support { return this.rows.at(id); }
    entry(id: Id<Entry>): Entry { return this.entryRows.at(id); }

    // The entry at this position of a support.
    entryAt(id: SupportId, position: uint32): Entry {
        const entries = this.at(id).entries;
        return this.entry(this.entries.at(entries, position));
    }

    entryCount(id: SupportId): uint32 { return this.entries.count(this.at(id).entries); }

    // The cells of all loans through which it was made.
    through(this: mut<Supports>, id: SupportId): SetId<Region> {
        while (this.ways.count() <= id.position) this.ways.append(0);
        const known = this.ways.at(id.position);
        if (known !== 0) return new Id<IdSet<Region>>(known - 1);
        let all = noMembers<Region>();
        for (let position: uint32 = 0; position < this.entryCount(id); position += 1) {
            const entry = this.entryAt(id, position);
            all = this.cells.union(all, entry.through);
        }
        this.ways.replace(id.position, all.position + 1);
        return all;
    }

    private internEntry(this: mut<Supports>, row: Entry): Id<Entry> {
        const next = this.entryRows.count();
        const region = row.region.position;
        const flag: uint32 = row.cleans ? 1 : 0;
        const way = row.through.position * 2 + flag;
        const known = row.pins ? this.pinning.insert(region, way, next)
            : row.changes ? this.changing.insert(region, way, next) : this.reading.insert(region, way, next);
        return known === null ? this.entryRows.add(row) : new Id<Entry>(known);
    }

    // A broken way breaks the loan, so all ways to one region with one access are one entry.
    private together(this: mut<Supports>, left: SetId<Entry>, right: SetId<Entry>): SetId<Entry> {
        if (left.same(right) || this.entries.count(right) === 0) return left;
        if (this.entries.count(left) === 0) return right;
        let rows = new IdList<Entry>();
        this.gather(rows, left);
        this.gather(rows, right);
        for (let position: uint32 = 0; position < rows.count(); position += 1) {
            const row = this.entry(rows.at(position));
            this.places.replace(placeOf(row), 0);
        }
        ascend(rows);
        return this.entries.intern(rows);
    }

    private gather(this: mut<Supports>, rows: mut<IdList<Entry>>, set: SetId<Entry>): void {
        const count = this.entries.count(set);
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = this.entries.at(set, position);
            const row = this.entry(id);
            const place = placeOf(row);
            while (this.places.count() <= place) this.places.append(0);
            const known = this.places.at(place);
            if (known === 0) {
                rows.append(id);
                this.places.replace(place, rows.count());
                continue;
            }
            const before = this.entry(rows.at(known - 1));
            const all = this.cells.union(before.through, row.through);
            const both = this.internEntry(new Entry(row.region, row.changes, row.pins, before.cleans || row.cleans, all));
            rows.replace(known - 1, both);
        }
    }

    // Whether the release of the value that holds the loan uses it.
    cleans(id: SupportId): boolean {
        for (let position: uint32 = 0; position < this.entryCount(id); position += 1) {
            if (this.entryAt(id, position).cleans) return true;
        }
        return false;
    }

    // The same loans in a closure whose release uses them.
    cleaning(this: mut<Supports>, id: SupportId): SupportId {
        const breaks = this.at(id).breaks;
        let result = this.intern(new Support(noMembers<Entry>(), breaks));
        for (let position: uint32 = 0; position < this.entryCount(id); position += 1) {
            const row = this.entryAt(id, position);
            result = this.withEntry(result, new Entry(row.region, row.changes, row.pins, true, row.through));
        }
        return result;
    }

    intern(this: mut<Supports>, row: Support): SupportId {
        const next = this.rows.count();
        const known = this.known.insert(row.entries.position, row.breaks.position, next);
        return known === null ? this.rows.add(row) : new Id<Support>(known);
    }

    withEntry(this: mut<Supports>, id: SupportId, row: Entry): SupportId {
        const before = this.at(id);
        const entry = this.internEntry(row);
        const other = this.entries.single(entry);
        const entries = this.together(before.entries, other);
        return this.intern(new Support(entries, before.breaks));
    }

    brokenBy(this: mut<Supports>, id: SupportId, operation: Id<OperationRow>): SupportId {
        const before = this.at(id);
        const breaks = this.operations.add(before.breaks, operation);
        return this.intern(new Support(before.entries, breaks));
    }

    // The same loan as if nothing had broken it.
    whole(this: mut<Supports>, id: SupportId): SupportId {
        const entries = this.at(id).entries;
        return this.intern(new Support(entries, noMembers<OperationRow>()));
    }

    union(this: mut<Supports>, left: SupportId, right: SupportId): SupportId {
        if (left.same(right)) return left;
        const first = this.at(left);
        const second = this.at(right);
        const entries = this.together(first.entries, second.entries);
        const breaks = this.operations.union(first.breaks, second.breaks);
        return this.intern(new Support(entries, breaks));
    }
}

function placeOf(row: Entry): uint32 {
    const first = row.region.position * 3;
    if (row.pins) return first + 2;
    return row.changes ? first + 1 : first;
}

// The rows are nearly in order.
function ascend(rows: mut<IdList<Entry>>): void {
    for (let position: uint32 = 1; position < rows.count(); position += 1) {
        const row = rows.at(position);
        let at = position;
        while (at > 0 && rows.at(at - 1).position > row.position) {
            const later = rows.at(at - 1);
            rows.replace(at, later);
            at -= 1;
        }
        rows.replace(at, row);
    }
}
