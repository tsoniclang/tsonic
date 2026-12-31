import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { IdList } from "../../base/identity/list.js";
import { noMembers } from "../../base/identity/sets.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Access, by, Entry, Reached, supplied, Way } from "./entries.js";
import type { Storage } from "./storage.js";
import { type Lending, noSupport, type SupportId, type Supports } from "./supports.js";

// Whether a loan at this position of a value can be below a place that a loan of the type `seen` refers to.
function below(storage: mut<Storage>, type: TypeId, position: uint32, seen: TypeId | null): boolean {
    if (seen === null) {
        return true;
    }
    let at = type;
    const depth = storage.evidence.loan(type, position).depth;
    for (let step: uint32 = 0; step < depth; step += 1) {
        if (storage.evidence.fits(at, seen)) {
            return true;
        }
        const field = storage.evidence.field(at, storage.evidence.loanField(type, position, step));
        if (!field.content.owned()) {
            return false;
        }
        at = field.type;
    }
    return storage.placing(at, seen).holds;
}

// The cells of the loans that can be in a place somewhere inside of a region.
function gather(storage: mut<Storage>, region: RegionId, result: mut<IdList<Region>>): void {
    const first = result.count();
    const seen = storage.typeOf(region);
    const base = storage.regions.base(region);
    const type = storage.typeOf(base);
    if (type === null || storage.holder(base) !== null) {
        result.append(storage.cell(base));
        return;
    }
    for (let position: uint32 = 0; position < storage.evidence.loanCount(type); position += 1) {
        if (!below(storage, type, position, seen)) {
            continue;
        }
        const cell = storage.position(base, type, position);
        // Positions with one cell follow each other.
        if (result.count() === first || !result.at(result.count() - 1).same(cell)) {
            result.append(cell);
        }
    }
    storage.work += storage.evidence.loanCount(type);
}

function spots(storage: mut<Storage>, region: RegionId): IdList<Region> {
    let result = new IdList<Region>();
    gather(storage, region, result);
    return move(result);
}

// The cells of the loans in a place of this type, or of the loan that the place is itself. One loan position can have several of
// them, and all positions the same ones, if nobody knows which place it is.
export class Cells {
    private readonly rows: IdList<Region>;
    // The number of loan positions.
    readonly positions: uint32;
    // Every position can be in each of the cells.
    readonly loose: boolean;

    constructor(storage: mut<Storage>, region: RegionId, type: TypeId, owned: boolean) {
        this.positions = owned ? storage.evidence.loanCount(type) : 1;
        this.loose = storage.loose(region);
        this.rows = this.loose ? spots(storage, region) : storage.all(region, type, owned);
    }

    count(position: uint32): uint32 {
        return this.loose ? this.rows.count() : 1;
    }
    at(position: uint32, next: uint32): RegionId {
        return this.rows.at(this.loose ? next : position);
    }
}

// The cells of the loan that a place is itself.
export function loanCells(storage: mut<Storage>, region: RegionId, result: mut<IdList<Region>>): void {
    if (storage.loose(region)) {
        gather(storage, region, result);
    } else {
        result.append(storage.cell(region));
    }
}

// The cells of a loan position in a value of this type.
export function positionCells(storage: mut<Storage>, region: RegionId, type: TypeId, position: uint32): IdList<Region> {
    if (storage.loose(region)) {
        return spots(storage, region);
    }
    let result = new IdList<Region>();
    result.append(storage.position(region, type, position));
    return move(result);
}

// Whether the loan at this position of a value can lead to a place that a loan of the type `seen` refers to.
function leads(storage: mut<Storage>, type: TypeId, position: uint32, seen: TypeId): boolean {
    let at = type;
    const depth = storage.evidence.loan(type, position).depth;
    for (let step: uint32 = 0; step < depth; step += 1) {
        const field = storage.evidence.field(at, storage.evidence.loanField(type, position, step));
        at = field.type;
        if (field.content.owned()) {
            continue;
        }
        const target = storage.placing(at, seen);
        return target.holds || target.behind;
    }
    return storage.placing(at, seen).behind;
}

// What is known about a cell that has no row: it has what the caller has put there, or nothing. If the type is open, the instance asks.
export function usualIn(storage: mut<Storage>, supports: mut<Supports>, cell: RegionId): SupportId {
    if (!storage.given(storage.regions.at(cell).root) || storage.unsaid(cell) || storage.noSource(cell)) {
        return noSupport();
    }
    const changes = storage.lends(cell);
    const target = storage.target(cell);
    return supports.withEntry(
        noSupport(),
        new Entry(target, new Access(changes, false, false), by(noMembers<Region>()), supplied()),
    );
}

export function supportIn(storage: mut<Storage>, supports: mut<Supports>, held: Lending, cell: RegionId): SupportId {
    const row = held.get(cell);
    return row === null ? usualIn(storage, supports, cell) : row;
}

// The regions that a loan from a call can lead to.
class Search {
    // The type of the places that are looked for.
    private readonly seen: TypeId;
    // The loan is one for change.
    private readonly changes: boolean;
    rows: List<Reached>;
    private links: PairIndex;
    private readLinks: PairIndex;
    private pending: Uint32Vector;

    constructor(first: Reached, seen: TypeId, changes: boolean) {
        this.seen = seen;
        this.changes = changes;
        this.rows = createList<Reached>();
        this.links = new PairIndex();
        this.readLinks = new PairIndex();
        this.pending = new Uint32Vector(0xffff_ffff);
        appendRow(this.rows, first);
        this.pending.append(0);
    }

    // A later incoming path can add another parent after its successor
    // has been visited. Revisit that edge on growth. Keep two different
    // grants to the same backing separate, even in a recursive component.
    private add(this: mut<Search>, supports: mut<Supports>, cell: RegionId, id: uint32, reached: Reached): void {
        const next = rowCount(this.rows);
        const known = reached.way.readBacking
            ? this.readLinks.insert(cell.position, id, next)
            : this.links.insert(cell.position, id, next);
        if (known === null) {
            appendRow(this.rows, reached);
            this.pending.append(next);
            return;
        }
        const prior = rowAt(this.rows, known);
        const through = supports.cells.union(prior.way.through, reached.way.through);
        const needs = supports.cells.union(prior.way.needs, reached.way.needs);
        if (through.same(prior.way.through) && needs.same(prior.way.needs)) {
            return;
        }
        const way = new Way(through, needs, reached.way.view, reached.way.extent, reached.way.readBacking);
        exchangeRow(this.rows, known, new Reached(reached.region, way));
        this.pending.append(known);
    }

    close(this: mut<Search>, storage: mut<Storage>, supports: mut<Supports>, held: Lending): void {
        while (this.pending.count() !== 0) {
            const next = this.pending.pop();
            const row: Reached = rowAt(this.rows, next);
            this.follow(storage, supports, held, row);
        }
    }

    // A read edge can still lead to the contents of an UnsafeCell.
    // Follow the backing without changing the rights of the parent loan.
    private follow(
        this: mut<Search>,
        storage: mut<Storage>,
        supports: mut<Supports>,
        held: Lending,
        from: Reached,
    ): void {
        const type = storage.typeOf(from.region);
        // The input has brought loans of several types there. What is behind them has the same input.
        if (type === null || !storage.placing(type, this.seen).behind) {
            return;
        }
        const cells = new Cells(storage, from.region, type, true);
        for (let position: uint32 = 0; position < cells.positions; position += 1) {
            if (!cells.loose && !leads(storage, type, position, this.seen)) {
                continue;
            }
            for (let next: uint32 = 0; next < cells.count(position); next += 1) {
                const cell = cells.at(position, next);
                const support = supportIn(storage, supports, held, cell);
                const count = supports.entryCount(support);
                storage.work += 1 + count;
                for (let at: uint32 = 0; at < count; at += 1) {
                    const entry = supports.entryAt(support, at);
                    const region = storage.around(entry.region);
                    const read = this.changes && !entry.access.changes;
                    if (read) {
                        const outer = storage.typeOf(region);
                        if (outer !== null && !storage.placing(outer, this.seen).interior) {
                            continue;
                        }
                    }
                    const through = supports.cells.union(from.way.through, entry.way.through);
                    const needs = supports.cells.union(from.way.needs, entry.way.needs);
                    const way = new Way(
                        supports.cells.add(through, cell),
                        supports.cells.add(needs, cell),
                        null,
                        entry.way.extent,
                        read || entry.way.readBacking || from.way.readBacking,
                    );
                    const id = supports.entryId(support, at);
                    this.add(supports, cell, id.position, new Reached(region, way));
                }
            }
        }
    }
}

// The places of this type that the loan can refer to.
export function landings(
    storage: mut<Storage>,
    supports: mut<Supports>,
    held: Lending,
    entry: Entry,
    type: TypeId,
): List<Reached> {
    let result = createList<Reached>();
    if (!storage.unknown(entry.region)) {
        const region = storage.typed(entry.region, type);
        appendRow(result, new Reached(region, entry.way));
        return move(result);
    }
    const first = storage.around(entry.region);
    // Without loans in the value it does not matter which one it is.
    if (storage.evidence.loanCount(type) === 0) {
        const region = storage.inner(first, type);
        appendRow(result, new Reached(region, entry.way));
        return move(result);
    }
    let search = new Search(new Reached(first, entry.way), type, entry.access.changes);
    search.close(storage, supports, held);
    for (let position: uint32 = 0; position < rowCount(search.rows); position += 1) {
        const row: Reached = rowAt(search.rows, position);
        const whole = storage.typeOf(row.region);
        if (whole === null || storage.placing(whole, type).holds) {
            const region = storage.inner(row.region, type);
            appendRow(result, new Reached(region, row.way));
        }
    }
    storage.work += rowCount(search.rows);
    return move(result);
}
