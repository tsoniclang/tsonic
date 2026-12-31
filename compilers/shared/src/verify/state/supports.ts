import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type IdSet, IdSets, noMembers, type SetId } from "../../base/identity/sets.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Facts } from "../../flow/facts.js";
import type { Region } from "../../flow/regions.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type Crossing, Entry, Status } from "./entries.js";

// What is known about the loan in a cell. It cannot be used any more if an operation has broken it.
export class Support implements ImplicitlyCopyable {
    readonly entries: SetId<Entry>;
    readonly breaks: SetId<OperationRow>;

    readonly waits: SetId<Crossing>;

    constructor(entries: SetId<Entry>, breaks: SetId<OperationRow>, waits: SetId<Crossing>) {
        this.waits = waits;
        this.entries = entries;
        this.breaks = breaks;
    }

    broken(): boolean {
        return !this.breaks.same(noMembers<OperationRow>());
    }
}

export type SupportId = Id<Support>;

// What is known about each cell at one place of a body.
export type Lending = Facts<Region, Support>;

// The cell holds no loan.
export function noSupport(): SupportId {
    return new Id<Support>(0);
}

// Everything is stored once, so equal supports have the same id.
export class Supports {
    cells: IdSets<Region>;
    entries: IdSets<Entry>;
    operations: IdSets<OperationRow>;
    waits: IdSets<Crossing>;
    private pending: PairIndex;
    private entryRows: Arena<Entry>;
    private paths: PairIndex;
    private extents: PairIndex;
    private views: PairIndex;
    private grants: PairIndex;
    private rights: PairIndex;
    private sources: PairIndex;
    private identities: PairIndex;
    private rows: Arena<Support>;
    private known: PairIndex;
    // For each support one more than the set of all loans that it needs, or zero.
    private ways: Uint32Vector;
    constructor() {
        this.cells = new IdSets<Region>();
        this.entries = new IdSets<Entry>();
        this.operations = new IdSets<OperationRow>();
        this.waits = new IdSets<Crossing>();
        this.pending = new PairIndex();
        this.entryRows = new Arena<Entry>();
        this.paths = new PairIndex();
        this.extents = new PairIndex();
        this.views = new PairIndex();
        this.grants = new PairIndex();
        this.rights = new PairIndex();
        this.sources = new PairIndex();
        this.identities = new PairIndex();
        this.rows = new Arena<Support>();
        this.known = new PairIndex();
        this.ways = new Uint32Vector(0xffff_ffff);
        this.known.insert(0, 0, 0);
        this.rows.add(new Support(noMembers<Entry>(), noMembers<OperationRow>(), noMembers<Crossing>()));
    }

    at(id: SupportId): Support {
        return this.rows.at(id);
    }
    entry(id: Id<Entry>): Entry {
        return this.entryRows.at(id);
    }

    entryId(id: SupportId, position: uint32): Id<Entry> {
        return this.entries.at(this.at(id).entries, position);
    }

    entryAt(id: SupportId, position: uint32): Entry {
        return this.entry(this.entryId(id, position));
    }

    entryCount(id: SupportId): uint32 {
        return this.entries.count(this.at(id).entries);
    }

    // The cells of all loans that must not be broken when it is used.
    needs(this: mut<Supports>, id: SupportId): SetId<Region> {
        if (this.ways.count() <= id.position) {
            this.ways.extend(id.position + 1);
        }
        const known = this.ways.at(id.position);
        if (known !== 0) {
            return new Id<IdSet<Region>>(known - 1);
        }
        let all = noMembers<Region>();
        for (let position: uint32 = 0; position < this.entryCount(id); position += 1) {
            const entry = this.entryAt(id, position);
            all = this.cells.union(all, entry.way.needs);
        }
        this.ways.replace(id.position, all.position + 1);
        return all;
    }

    private internEntry(this: mut<Supports>, row: Entry): Id<Entry> {
        const view = row.way.view;
        const path = key(this.paths, row.way.through.position, row.way.needs.position);
        const extent = row.way.extent;
        const covered = key(this.extents, path, extent === null ? 0 : extent.position + 1);
        const viewed = key(this.views, covered, view === null ? 0 : view.position + 1);
        const source = key(this.sources, row.region.position, viewed);
        const grant = row.status.grant;
        const cut = row.status.cut;
        const status = key(this.grants, grant === null ? 0 : grant.position + 1, cut === null ? 0 : cut.position + 1);
        let access: uint32 = row.access.changes ? 1 : 0;
        if (row.access.pins) {
            access += 2;
        }
        if (row.access.cleans) {
            access += 4;
        }
        if (row.status.suspended) {
            access += 8;
        }
        if (row.way.readBacking) {
            access += 16;
        }
        const right = key(this.rights, status, access);
        const found = this.identities.insert(source, right, this.entryRows.count());
        return found === null ? this.entryRows.add(row) : new Id<Entry>(found);
    }

    cleans(id: SupportId): boolean {
        for (let position: uint32 = 0; position < this.entryCount(id); position += 1) {
            if (this.entryAt(id, position).access.cleans) {
                return true;
            }
        }
        return false;
    }

    cleaning(this: mut<Supports>, id: SupportId): SupportId {
        let result = noSupport();
        for (let i: uint32 = 0; i < this.entryCount(id); i += 1) {
            const row = this.entryAt(id, i);
            result = this.withEntry(result, row.cleaning());
        }
        const waits = this.at(id).waits;
        return this.waiting(result, waits);
    }

    private intern(this: mut<Supports>, row: Support): SupportId {
        const next = this.rows.count();
        const known = this.known.insert(row.entries.position, row.breaks.position, next);
        return known === null ? this.rows.add(row) : new Id<Support>(known);
    }

    private waiting(this: mut<Supports>, id: SupportId, waits: SetId<Crossing>): SupportId {
        if (waits.same(noMembers<Crossing>())) {
            return id;
        }
        const prior = this.pending.insert(id.position, waits.position, this.rows.count());
        if (prior !== null) {
            return new Id<Support>(prior);
        }
        const row = this.at(id);
        return this.rows.add(new Support(row.entries, row.breaks, waits));
    }

    delay(this: mut<Supports>, id: SupportId, grant: Id<Crossing>): SupportId {
        const row = this.at(id);
        const value = this.intern(new Support(row.entries, row.breaks, noMembers<Crossing>()));
        const waits = this.waits.add(row.waits, grant);
        return this.waiting(value, waits);
    }

    // The set of witnesses accelerates the common no-error query. It is
    // derived from entries, never used to mark a different entry broken.
    withEntry(this: mut<Supports>, id: SupportId, row: Entry): SupportId {
        const before = this.at(id);
        const entry = this.internEntry(row);
        const entries = this.entries.add(before.entries, entry);
        const cut = row.status.cut;
        const breaks = cut === null ? before.breaks : this.operations.add(before.breaks, cut);
        const value = this.intern(new Support(entries, breaks, noMembers<Crossing>()));
        return this.waiting(value, before.waits);
    }

    brokenAt(this: mut<Supports>, id: SupportId, index: uint32, by: OperationId): SupportId {
        let entries = new IdList<Entry>();
        entries.append(this.entryId(id, index));
        return this.conflicts(id, entries, by);
    }

    // Each selected entry refers to the incoming support. A replacement can
    // change the order or coalesce entries, so never select on the new ids.
    conflicts(this: mut<Supports>, id: SupportId, selected: IdList<Entry>, by: OperationId): SupportId {
        let cuts = new PairIndex();
        for (let i: uint32 = 0; i < selected.count(); i += 1) {
            cuts.insert(selected.at(i).position, 0, 0);
        }
        let result = noSupport();
        for (let i: uint32 = 0; i < this.entryCount(id); i += 1) {
            const entry = this.entryId(id, i);
            const row = this.entry(entry);
            const hit = cuts.lookup(entry.position, 0) !== null;
            result = this.withEntry(result, hit ? row.changed(row.status.broken(by)) : row);
        }
        const waits = this.at(id).waits;
        return this.waiting(result, waits);
    }

    // Ignore witnesses only to trace the cause of a diagnostic.
    whole(this: mut<Supports>, id: SupportId): SupportId {
        if (!this.at(id).broken()) {
            return id;
        }
        let result = noSupport();
        for (let i: uint32 = 0; i < this.entryCount(id); i += 1) {
            const row = this.entryAt(id, i);
            const status = new Status(row.status.grant, null, row.status.suspended);
            result = this.withEntry(result, row.changed(status));
        }
        const waits = this.at(id).waits;
        return this.waiting(result, waits);
    }

    union(this: mut<Supports>, left: SupportId, right: SupportId): SupportId {
        if (left.same(right)) {
            return left;
        }
        const first = this.at(left);
        const second = this.at(right);
        const entries = this.entries.union(first.entries, second.entries);
        const breaks = this.operations.union(first.breaks, second.breaks);
        const waits = this.waits.union(first.waits, second.waits);
        const value = this.intern(new Support(entries, breaks, noMembers<Crossing>()));
        return this.waiting(value, waits);
    }
}

function key(index: mut<PairIndex>, a: uint32, b: uint32): uint32 {
    const next = index.count();
    return index.insert(a, b, next) ?? next;
}
