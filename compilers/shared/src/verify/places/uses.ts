import { Id } from "../../base/identity/id.js";
import { type OperandUse, orderedUses } from "../../core/bodies/accesses.js";
import { useLend, usePut } from "../../core/bodies/verified.js";
import { Place, type PlaceId } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Link, type Path, Trace } from "./chains.js";
import { IdList } from "../../base/identity/list.js";
import { noMembers } from "../../base/identity/sets.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import type { Records } from "./records.js";
import { givenBy } from "../state/returns.js";
import type { Ledger } from "./access.js";
import { relays } from "../state/arms.js";
import type { Lending, SupportId } from "../state/supports.js";
import { Borrow, Pin } from "../../core/operations/transfer.js";
import { mutablePassing, readPassing } from "../../types/rows/type-rows.js";
import type { Entry } from "../state/entries.js";

// A temporary was filled by `since`. What was broken before has been reported there.
export class Window implements ImplicitlyCopyable {
    readonly since: OperationId | null;
    readonly now: OperationId;

    constructor(since: OperationId | null, now: OperationId) {
        this.since = since;
        this.now = now;
    }

    has(operation: OperationId): boolean {
        const since = this.since;
        return since === null || (since.position < operation.position && operation.position < this.now.position);
    }
}

// The slots that have ended on the edge that the walk looks at. They end one after the other.
export class Endings {
    private edge: Edge | null;
    private previous: OperationId | null;
    private round: uint32;
    // The round in which each scope was left.
    private rounds: Uint32Vector;
    // The scope that is left now, and the position of the first slot in it that is still there.
    private scope: ScopeId | null;
    private rank: uint32;
    active: boolean;

    constructor() {
        this.edge = null;
        this.previous = null;
        this.round = 0;
        this.rounds = new Uint32Vector(0xffff_ffff);
        this.scope = null;
        this.rank = 0;
        this.active = false;
    }

    leave(this: mut<Endings>, scope: ScopeId, edge: Edge, end: OperationId | null): void {
        const last = this.edge;
        while (this.rounds.count() <= scope.position) {
            this.rounds.append(0);
        }
        // Matched returns can visit the same edge again with a different
        // set of ended scopes. One unwind runs strictly outwards, ending
        // at the root, whose closing operation is absent.
        const inner = this.previous;
        this.previous = end;
        if (last === null || !last.same(edge) || inner === null || (end !== null && end.position <= inner.position)) {
            this.edge = edge;
            this.round += 1;
        }
        this.rounds.replace(scope.position, this.round);
        this.scope = scope;
        this.rank = 0;
        this.active = true;
    }

    until(this: mut<Endings>, rank: uint32): void {
        this.rank = rank;
    }

    // All slots of the scope have ended.
    done(this: mut<Endings>): void {
        this.scope = null;
        this.active = false;
    }

    past(records: Records, slot: SlotId): boolean {
        const scope = records.body.rows.slots.at(slot).scope;
        if (scope.position >= this.rounds.count() || this.rounds.at(scope.position) !== this.round) {
            return false;
        }
        const open = this.scope;
        if (open !== null && open.same(scope) && records.scopes.rank(slot) >= this.rank) {
            return false;
        }
        const edge = this.edge;
        const result = edge === null ? null : givenBy(records.body, edge);
        return result === null || !slot.same(result);
    }

    private ended(ledger: Ledger, region: RegionId): boolean {
        const slot = ledger.rootOf(region);
        const row = ledger.body.rows.slots.at(slot);
        return this.past(ledger.records, slot) && !relays(row) && !ledger.storage.behind(region);
    }

    // Whether the loan needs one of them.
    needed(ledger: Ledger, support: SupportId): boolean {
        if (!this.active) {
            return false;
        }
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const entry = ledger.supports.entryAt(support, position);
            if (this.ended(ledger, entry.region)) {
                return true;
            }
            for (let step: uint32 = 0; step < ledger.supports.cells.count(entry.way.needs); step += 1) {
                if (this.ended(ledger, ledger.supports.cells.at(entry.way.needs, step))) {
                    return true;
                }
            }
        }
        return false;
    }
}

// Finds out why a loan cannot be used.
export class Search {
    // The round in which each region was looked at last.
    private seen: Uint32Vector;
    private round: uint32;

    constructor() {
        this.seen = new Uint32Vector(0xffff_ffff);
        this.round = 0;
    }

    private first(this: mut<Search>, cell: RegionId): boolean {
        while (this.seen.count() <= cell.position) {
            this.seen.append(0);
        }
        if (this.seen.at(cell.position) === this.round) {
            return false;
        }
        this.seen.replace(cell.position, this.round);
        return true;
    }

    // Whether something has broken this loan and none of those that it needs.
    alone(
        this: mut<Search>,
        ledger: mut<Ledger>,
        held: Lending,
        endings: Endings,
        cell: RegionId,
        window: Window,
    ): boolean {
        const support = ledger.supportOf(held, cell);
        return broken(ledger, support, window) && !explained(ledger, held, endings, support);
    }

    // Whether a loan that this one needs is broken, in any order. Most uses end here.
    private fails(
        this: mut<Search>,
        ledger: mut<Ledger>,
        held: Lending,
        endings: Endings,
        cell: RegionId,
        window: Window,
    ): boolean {
        if (!endings.active && !ledger.damaged(held)) {
            return false;
        }
        this.round += 1;
        let pending = new IdList<Region>();
        this.first(cell);
        pending.append(cell);
        while (pending.count() !== 0) {
            const next = pending.pop();
            const support = ledger.supportOf(held, next);
            if (broken(ledger, support, window) || endings.needed(ledger, support)) {
                return true;
            }
            let near = new IdList<Region>();
            inside(ledger, held, support, near);
            // Parent failures travel with the actual grant. Looking up
            // every parent here combines incompatible paths after a join.
            ledger.work += 1;
            for (let position: uint32 = 0; position < near.count(); position += 1) {
                if (this.first(near.at(position))) {
                    pending.append(near.at(position));
                }
            }
        }
        return false;
    }

    // The nearest loan that an operation has broken by itself. Null if the loan in the cell can be used.
    cause(
        this: mut<Search>,
        ledger: mut<Ledger>,
        held: Lending,
        endings: Endings,
        cell: RegionId,
        window: Window,
    ): RegionId | null {
        if (!this.fails(ledger, held, endings, cell, window)) {
            return null;
        }
        this.round += 1;
        let pending = new IdList<Region>();
        pending.append(cell);
        while (pending.count() !== 0) {
            const next = pending.pop();
            if (!this.first(next)) {
                continue;
            }
            const support = ledger.supportOf(held, next);
            const failed = broken(ledger, support, window) || endings.needed(ledger, support);
            if (failed && !explained(ledger, held, endings, support)) {
                return next;
            }
            inside(ledger, held, support, pending);
            if (failed) {
                outside(ledger, held, support, pending);
            }
        }
        return null;
    }
}

function broken(ledger: Ledger, support: SupportId, window: Window): boolean {
    const breaks = ledger.supports.at(support).breaks;
    for (let position: uint32 = 0; position < ledger.supports.operations.count(breaks); position += 1) {
        if (window.has(ledger.supports.operations.at(breaks, position))) {
            return true;
        }
    }
    return false;
}

// Whether everything that has broken the loan has also broken one that it needs.
function explained(ledger: mut<Ledger>, held: Lending, endings: Endings, support: SupportId): boolean {
    const cells = ledger.supports.needs(support);
    const count = ledger.supports.cells.count(cells);
    ledger.work += 1 + count;
    let all = noMembers<OperationRow>();
    let open = endings.needed(ledger, support);
    for (let position: uint32 = 0; position < count; position += 1) {
        const near = ledger.supports.cells.at(cells, position);
        const other = ledger.supportOf(held, near);
        if (endings.needed(ledger, other)) {
            open = false;
        }
        const breaks = ledger.supports.at(other).breaks;
        all = ledger.supports.operations.union(all, breaks);
    }
    if (open) {
        return false;
    }
    const own = ledger.supports.at(support).breaks;
    for (let position: uint32 = 0; position < ledger.supports.operations.count(own); position += 1) {
        if (!ledger.supports.operations.contains(all, ledger.supports.operations.at(own, position))) {
            return false;
        }
    }
    return true;
}

// The loans that it needs. The nearest one, which has the longest way itself, comes last and is taken first.
function outside(ledger: mut<Ledger>, held: Lending, support: SupportId, pending: mut<IdList<Region>>): void {
    const cells = ledger.supports.needs(support);
    const count = ledger.supports.cells.count(cells);
    ledger.work += 1 + count;
    let lengths = new Uint32Vector(0xffff_ffff);
    let order = new Uint32Vector(0xffff_ffff);
    for (let position: uint32 = 0; position < count; position += 1) {
        const near = ledger.supports.cells.at(cells, position);
        const other = ledger.supportOf(held, near);
        const way = ledger.supports.needs(other);
        lengths.append(ledger.supports.cells.count(way));
        order.append(position);
        for (let at = position; at > 0 && lengths.at(order.at(at - 1)) > lengths.at(position); at -= 1) {
            const later = order.at(at - 1);
            order.replace(at, later);
            order.replace(at - 1, position);
        }
    }
    for (let position: uint32 = 0; position < order.count(); position += 1) {
        pending.append(ledger.supports.cells.at(cells, order.at(position)));
    }
}

// The loans inside of what it refers to.
function inside(ledger: mut<Ledger>, held: Lending, support: SupportId, pending: mut<IdList<Region>>): void {
    for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
        const region = ledger.supports.entryAt(support, position).region;
        loansIn(ledger, held, region, pending);
    }
}

// The loans that a region contains and that an operation has changed. All others can be used.
export function loansIn(ledger: mut<Ledger>, held: Lending, region: RegionId, found: mut<IdList<Region>>): void {
    const root = ledger.storage.regions.at(region).root;
    // A place somewhere inside can be any of them.
    if (ledger.storage.loose(region)) {
        const base = ledger.storage.regions.base(region);
        loansIn(ledger, held, base, found);
        return;
    }
    const holder = ledger.storage.holder(region);
    let next = ledger.storage.first(root);
    while (next !== null) {
        const cell: RegionId = next;
        next = ledger.storage.after(cell);
        ledger.work += 1;
        if (held.get(cell) === null) {
            continue;
        }
        const part = holder !== null && holder.same(cell);
        if (part || ledger.storage.regions.reaches(cell, region)) {
            found.append(cell);
        }
    }
}

class Candidate implements ImplicitlyCopyable {
    readonly cell: RegionId;
    readonly entry: Entry;
    readonly required: boolean;

    constructor(cell: RegionId, entry: Entry, required: boolean) {
        this.cell = cell;
        this.entry = entry;
        this.required = required;
    }
}

function source(ledger: Ledger, entry: Entry): Path {
    const grant = entry.status.grant;
    if (grant !== null) {
        const op = ledger.body.row(grant).operation;
        if (is<Borrow>(op)) {
            return op.place;
        }
        if (is<Pin>(op)) {
            return op.place;
        }
    }
    return ledger.rootOf(entry.region);
}

class Visit implements ImplicitlyCopyable {
    readonly current: Candidate;
    readonly index: uint32;
    readonly previous: uint32 | null;

    constructor(current: Candidate, index: uint32, previous: uint32 | null) {
        this.current = current;
        this.index = index;
        this.previous = previous;
    }
}

function repeated(path: List<Visit>, at: uint32, cell: RegionId): boolean {
    let i: uint32 | null = at;
    while (i !== null) {
        const visit = rowAt(path, i);
        if (visit.current.cell.same(cell)) {
            return true;
        }
        i = visit.previous;
    }
    return false;
}

// Through is transitive. Do not present a grandparent as a separate source.
function indirect(ledger: Ledger, choices: List<Candidate>, candidate: Candidate): boolean {
    for (let j: uint32 = 0; j < rowCount(choices); j += 1) {
        const other = rowAt(choices, j);
        if (other.cell.same(candidate.cell)) {
            continue;
        }
        if (!ledger.supports.cells.contains(other.entry.way.through, candidate.cell)) {
            continue;
        }
        if (!ledger.supports.cells.contains(candidate.entry.way.through, other.cell)) {
            return true;
        }
    }
    return false;
}

function parents(
    ledger: mut<Ledger>,
    held: Lending,
    visits: List<Visit>,
    at: uint32,
    result: mut<List<Candidate>>,
): void {
    const entry = rowAt(visits, at).current.entry;
    const cells = entry.way.through;
    for (let j: uint32 = 0; j < ledger.supports.cells.count(cells); j += 1) {
        const cell = ledger.supports.cells.at(cells, j);
        if (repeated(visits, at, cell)) {
            continue;
        }
        const required = ledger.supports.cells.contains(entry.way.needs, cell);
        const support = ledger.supportOf(held, cell);
        for (let k: uint32 = 0; k < ledger.supports.entryCount(support); k += 1) {
            const other = ledger.supports.entryAt(support, k);
            if (other.status.cut !== null || !ledger.storage.regions.overlaps(entry.region, other.region)) {
                continue;
            }
            appendRow(result, new Candidate(cell, other, required));
        }
    }
}

function visit(ledger: mut<Ledger>, visits: mut<List<Visit>>, next: Candidate, prior: uint32 | null): void {
    const child = prior === null ? null : rowAt(visits, prior).index;
    const access = next.entry.access.changes ? mutablePassing : readPassing;
    const link = new Link(source(ledger, next.entry), access, next.entry.status.grant, next.required, child);
    const index = ledger.uses.chains.add(link);
    appendRow(visits, new Visit(next, index, prior));
}

function collect(ledger: mut<Ledger>, held: Lending, cell: RegionId, roots: mut<List<uint32>>): void {
    const support = ledger.supportOf(held, cell);
    let visits = createList<Visit>();
    for (let i: uint32 = 0; i < ledger.supports.entryCount(support); i += 1) {
        const entry = ledger.supports.entryAt(support, i);
        if (entry.status.cut === null) {
            visit(ledger, visits, new Candidate(cell, entry, false), null);
        }
    }
    for (let i: uint32 = 0; i < rowCount(visits); i += 1) {
        let choices = createList<Candidate>();
        parents(ledger, held, visits, i, choices);
        const before = rowCount(visits);
        for (let j: uint32 = 0; j < rowCount(choices); j += 1) {
            const candidate = rowAt(choices, j);
            if (!indirect(ledger, choices, candidate)) {
                visit(ledger, visits, candidate, i);
            }
        }
        if (rowCount(visits) === before) {
            appendRow(roots, rowAt(visits, i).index);
        }
        ledger.work += rowCount(choices) + 1;
    }
}

class Occurrence implements ImplicitlyCopyable {
    readonly operation: OperationId | null;
    readonly order: uint32;
    readonly at: Path;
    readonly waiting: boolean;

    constructor(operation: OperationId | null, order: uint32, at: Path, waiting: boolean) {
        this.operation = operation;
        this.order = order;
        this.at = at;
        this.waiting = waiting;
    }
}

function traceCell(ledger: mut<Ledger>, held: Lending, site: Occurrence, cell: RegionId): void {
    const point = ledger.observing;
    if (point === null) {
        return;
    }
    let roots = createList<uint32>();
    collect(ledger, held, cell, roots);
    for (let i: uint32 = 0; i < rowCount(roots); i += 1) {
        const trace = new Trace(site.at, rowAt(roots, i), point);
        ledger.uses.note(site.operation, site.order, trace, site.waiting);
    }
}

export function endUses(ledger: mut<Ledger>, held: Lending, slot: SlotId, cells: IdList<Region>): void {
    if (ledger.observing === null) {
        return;
    }
    const site = new Occurrence(null, slot.position, slot, false);
    for (let i: uint32 = 0; i < cells.count(); i += 1) {
        traceCell(ledger, held, site, cells.at(i));
    }
}

export function liveUses(ledger: mut<Ledger>, held: Lending, slot: SlotId, cell: RegionId): void {
    if (ledger.observing === null) {
        return;
    }
    const site = new Occurrence(ledger.operation(), slot.position, slot, true);
    traceCell(ledger, held, site, cell);
}

function tracePlace(ledger: mut<Ledger>, held: Lending, site: Occurrence, place: PlaceId, use: OperandUse): void {
    const reach = ledger.reach(held, place);
    if (reach === null) {
        return;
    }
    let cells = new IdList<Region>();
    for (let i: uint32 = 0; i < rowCount(reach.crossed); i += 1) {
        const via = rowAt(reach.crossed, i).way.through;
        for (let j: uint32 = 0; j < ledger.supports.cells.count(via); j += 1) {
            const cell = ledger.supports.cells.at(via, j);
            traceCell(ledger, held, site, cell);
        }
    }
    const point = ledger.observing;
    if (use.action.same(useLend) && point !== null && rowCount(reach.crossed) === 0) {
        const direct = ledger.uses.chains.add(new Link(place, use.access, site.operation, false, null));
        ledger.uses.note(site.operation, site.order, new Trace(place, direct, point), false);
    }
    if (use.action.same(usePut) && !reach.content.owned()) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(reach.ends); i += 1) {
        const region = rowAt(reach.ends, i).region;
        loansIn(ledger, held, region, cells);
    }
    for (let i: uint32 = 0; i < cells.count(); i += 1) {
        traceCell(ledger, held, site, cells.at(i));
    }
}

export function observe(ledger: mut<Ledger>, held: Lending, operation: OperationId, put: boolean): void {
    if (ledger.observing === null) {
        return;
    }
    const rows = orderedUses(ledger.body, operation);
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const use: OperandUse = rowAt(rows, i);
        if (put !== use.action.same(usePut)) {
            continue;
        }
        const at = use.subject;
        if (is<Id<Place>>(at)) {
            tracePlace(ledger, held, new Occurrence(operation, i, at, false), at, use);
        } else if (is<Id<Slot>>(at) && !ledger.storage.bare(at)) {
            const cells = ledger.storage.ofSlot(at);
            const site = new Occurrence(operation, i, at, false);
            for (let j: uint32 = 0; j < cells.count(); j += 1) {
                traceCell(ledger, held, site, cells.at(j));
            }
        }
    }
}
