import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type OperandUse, orderedUses } from "../../core/bodies/uses.js";
import { type Facts, type Subject, Support, SupportDetails, useLend, usePut } from "../../core/bodies/verified.js";
import type { Start, StartId } from "../../core/bodies/ways.js";
import { Borrow, Pin } from "../../core/operations/transfer.js";
import { Place, type PlaceId, type Step, TargetStep } from "../../core/storage/place.js";
import { Run } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { mutablePassing, type PassingMode, readPassing } from "../../types/rows/type-rows.js";
import type { Entry } from "../state/entries.js";
import { NewPlace } from "./journal.js";
import type { Records } from "./records.js";
import { IdList } from "../../base/identity/list.js";
import { noMembers } from "../../base/identity/sets.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Ledger } from "./access.js";
import { relays } from "../state/arms.js";
import type { Lending, SupportId } from "../state/supports.js";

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
    private round: uint32;
    // The round in which each scope was left.
    private rounds: Uint32Vector;
    // The scope that is left now, and the position of the first slot in it that is still there.
    private scope: ScopeId | null;
    private rank: uint32;
    active: boolean;

    constructor() {
        this.edge = null;
        this.round = 0;
        this.rounds = new Uint32Vector(0xffff_ffff);
        this.scope = null;
        this.rank = 0;
        this.active = false;
    }

    leave(this: mut<Endings>, scope: ScopeId, edge: Edge): void {
        const last = this.edge;
        while (this.rounds.count() <= scope.position) this.rounds.append(0);
        if (last === null || !last.same(edge) || this.rounds.at(scope.position) === this.round) {
            this.edge = edge;
            this.round += 1;
        }
        this.rounds.replace(scope.position, this.round);
        this.scope = scope;
        this.rank = 0;
        this.active = true;
    }

    until(this: mut<Endings>, rank: uint32): void { this.rank = rank; }

    // All slots of the scope have ended.
    done(this: mut<Endings>): void {
        this.scope = null;
        this.active = false;
    }

    private ended(ledger: Ledger, region: RegionId): boolean {
        const slot = ledger.rootOf(region);
        const row = ledger.body.rows.slots.at(slot);
        const scope = row.scope;
        if (scope.position >= this.rounds.count() || this.rounds.at(scope.position) !== this.round) return false;
        const open = this.scope;
        if (open !== null && open.same(scope) && ledger.scopes.rank(slot) >= this.rank) return false;
        return !relays(row) && !ledger.storage.behind(region);
    }

    // Whether the loan needs one of them.
    needed(ledger: Ledger, support: SupportId): boolean {
        if (!this.active) return false;
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const entry = ledger.supports.entryAt(support, position);
            if (this.ended(ledger, entry.region)) return true;
            for (let step: uint32 = 0; step < ledger.supports.cells.count(entry.way.needs); step += 1) {
                if (this.ended(ledger, ledger.supports.cells.at(entry.way.needs, step))) return true;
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
        while (this.seen.count() <= cell.position) this.seen.append(0);
        if (this.seen.at(cell.position) === this.round) return false;
        this.seen.replace(cell.position, this.round);
        return true;
    }

    // Whether something has broken this loan and none of those that it needs.
    alone(this: mut<Search>, ledger: mut<Ledger>, held: Lending, endings: Endings, cell: RegionId, window: Window): boolean {
        const support = ledger.supportOf(held, cell);
        return broken(ledger, support, window) && !explained(ledger, held, endings, support);
    }

    // Whether a loan that this one needs is broken, in any order. Most uses end here.
    private fails(this: mut<Search>, ledger: mut<Ledger>, held: Lending, endings: Endings, cell: RegionId, window: Window): boolean {
        if (!endings.active && !ledger.damaged(held)) return false;
        this.round += 1;
        let pending = new IdList<Region>();
        this.first(cell);
        pending.append(cell);
        while (pending.count() !== 0) {
            const next = pending.pop();
            const support = ledger.supportOf(held, next);
            if (broken(ledger, support, window) || endings.needed(ledger, support)) return true;
            let near = new IdList<Region>();
            inside(ledger, held, support, near);
            const cells = ledger.supports.needs(support);
            const count = ledger.supports.cells.count(cells);
            ledger.work += 1 + count;
            for (let position: uint32 = 0; position < count; position += 1) near.append(ledger.supports.cells.at(cells, position));
            for (let position: uint32 = 0; position < near.count(); position += 1) {
                if (this.first(near.at(position))) pending.append(near.at(position));
            }
        }
        return false;
    }

    // The nearest loan that an operation has broken by itself. Null if the loan in the cell can be used.
    cause(this: mut<Search>, ledger: mut<Ledger>, held: Lending, endings: Endings, cell: RegionId, window: Window): RegionId | null {
        if (!this.fails(ledger, held, endings, cell, window)) return null;
        this.round += 1;
        let pending = new IdList<Region>();
        pending.append(cell);
        while (pending.count() !== 0) {
            const next = pending.pop();
            if (!this.first(next)) continue;
            const support = ledger.supportOf(held, next);
            const failed = broken(ledger, support, window) || endings.needed(ledger, support);
            if (failed && !explained(ledger, held, endings, support)) return next;
            inside(ledger, held, support, pending);
            outside(ledger, held, support, pending);
        }
        return null;
    }
}

function broken(ledger: Ledger, support: SupportId, window: Window): boolean {
    const breaks = ledger.supports.at(support).breaks;
    for (let position: uint32 = 0; position < ledger.supports.operations.count(breaks); position += 1) {
        if (window.has(ledger.supports.operations.at(breaks, position))) return true;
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
        if (endings.needed(ledger, other)) open = false;
        const breaks = ledger.supports.at(other).breaks;
        all = ledger.supports.operations.union(all, breaks);
    }
    if (open) return false;
    const own = ledger.supports.at(support).breaks;
    for (let position: uint32 = 0; position < ledger.supports.operations.count(own); position += 1) {
        if (!ledger.supports.operations.contains(all, ledger.supports.operations.at(own, position))) return false;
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
        if (held.get(cell) === null) continue;
        const part = holder !== null && holder.same(cell);
        if (part || ledger.storage.regions.reaches(cell, region)) found.append(cell);
    }
}

// Captured only at settled visits. The arena of rights belongs to the
// loan walk. Keep body identities here so it can be discarded afterwards.
type Path = PlaceId | SlotId;

class Link implements ImplicitlyCopyable {
    readonly place: Path;
    readonly access: PassingMode;
    readonly grant: OperationId | null;
    readonly required: boolean;

    constructor(place: Path, access: PassingMode, grant: OperationId | null, required: boolean) {
        this.place = place;
        this.access = access;
        this.grant = grant;
        this.required = required;
    }
}

class Trace implements ImplicitlyCopyable {
    readonly at: Path;
    readonly source: Link;
    readonly parent: Link | null;
    readonly point: uint32;

    constructor(at: Path, source: Link, parent: Link | null, point: uint32) {
        this.at = at;
        this.source = source;
        this.parent = parent;
        this.point = point;
    }
}

export class UseRights implements ImplicitlyCopyable {
    readonly support: Run<Support>;
    readonly until: Run<Start>;

    constructor(support: Run<Support>, until: Run<Start>) {
        this.support = support;
        this.until = until;
    }
}

// Slot operands have no place row in the instruction. Intern a whole
// place once when a right actually refers to one of them.
class Paths {
    private known: PairIndex;
    constructor() { this.known = new PairIndex(); }

    place(this: mut<Paths>, records: Records, places: mut<List<NewPlace>>, path: Path): PlaceId {
        if (is<Id<Place>>(path)) return path;
        const next = records.body.rows.places.count() + rowCount(places);
        const before = this.known.insert(path.position, 0, next);
        if (before !== null) return new Id<Place>(before);
        const slot = records.body.slot(path);
        appendRow(places, new NewPlace(path, createList<Step>(), slot.type));
        return new Id<Place>(next);
    }
}

function projection(records: Records, facts: mut<Facts>, path: Path): Run<Step> {
    if (!is<Id<Place>>(path)) return new Run<Step>(0, 0);
    const steps = records.body.place(path).steps;
    for (let i: uint32 = steps.count; i > 0; i -= 1) {
        if (!is<TargetStep>(records.body.step(records.body.at(steps, i - 1)))) continue;
        const tail = new Run<Step>(steps.first + i, steps.count - i);
        return facts.pool.copyRun(records.body.rows.pool, tail);
    }
    return new Run<Step>(0, 0);
}

function publishPath(paths: mut<Paths>, records: Records, places: mut<List<NewPlace>>, facts: mut<Facts>, trace: Trace): Id<Support> {
    const at = paths.place(records, places, trace.at);
    const via = paths.place(records, places, trace.source.place);
    const parent = trace.parent;
    if (parent === null) {
        const direct = new SupportDetails(null, new Run<Step>(0, 0), false);
        return facts.supports.add(new Support(at, via, trace.source.access, direct));
    }
    const backing = paths.place(records, places, parent.place);
    const direct = new SupportDetails(null, new Run<Step>(0, 0), false);
    const ancestor = facts.supports.add(new Support(via, backing, parent.access, direct));
    const through = projection(records, facts, trace.source.place);
    const details = new SupportDetails(ancestor, through, parent.required);
    return facts.supports.add(new Support(at, backing, trace.source.access, details));
}

export class UseEvidence {
    private rows: List<List<Trace>>;
    private operations: PairIndex;
    private actions: PairIndex;
    private live: PairIndex;
    private paths: Paths;
    private starts: PairIndex;
    private ends: PairIndex;
    private points: List<Uint32Vector>;

    constructor() {
        this.rows = createList<List<Trace>>();
        this.operations = new PairIndex();
        this.actions = new PairIndex();
        this.live = new PairIndex();
        this.paths = new Paths();
        this.starts = new PairIndex();
        this.ends = new PairIndex();
        this.points = createList<Uint32Vector>();
    }

    start(this: mut<UseEvidence>, point: uint32, id: StartId): void {
        this.starts.insert(point, 0, id.position);
    }

    private used(this: mut<UseEvidence>, link: Link, point: uint32): void {
        const grant = link.grant;
        if (grant === null || this.ends.insert(grant.position, point, 0) !== null) return;
        while (rowCount(this.points) <= grant.position) appendRow(this.points, new Uint32Vector(0xffff_ffff));
        let row: mut<Uint32Vector> = editRow(this.points, grant.position);
        row.append(point);
    }

    note(this: mut<UseEvidence>, operation: OperationId | null, index: uint32, row: Trace, waiting: boolean): void {
        const count = rowCount(this.rows);
        const prior = operation === null ? this.actions.insert(row.point, index, count)
            : waiting ? this.live.insert(operation.position, index, count) : this.operations.insert(operation.position, index, count);
        if (prior === null) appendRow(this.rows, createList<Trace>());
        let traces: mut<List<Trace>> = editRow(this.rows, prior ?? count);
        appendRow(traces, row);
        if (waiting) return;
        this.used(row.source, row.point);
        const parent = row.parent;
        if (parent !== null && parent.required) this.used(parent, row.point);
    }

    private limits(row: Trace, found: mut<IdList<Start>>, seen: mut<PairIndex>): void {
        const grant = row.source.grant;
        if (grant === null || grant.position >= rowCount(this.points)) return;
        const points: borrow<Uint32Vector> = rowAt(this.points, grant.position);
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            const point = points.at(i);
            if (point === row.point) continue;
            const name = this.starts.lookup(point, 0);
            if (name !== null && seen.insert(name, 0, 0) === null) found.append(new Id<Start>(name));
        }
    }

    private publish(this: mut<UseEvidence>, records: Records, facts: mut<Facts>, places: mut<List<NewPlace>>,
        index: uint32 | null): UseRights {
        let rights = new IdList<Support>();
        let limits = new IdList<Start>();
        let seen = new PairIndex();
        if (index !== null) {
            const rows: borrow<List<Trace>> = rowAt(this.rows, index);
            for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
                const trace: Trace = rowAt(rows, i);
                rights.append(publishPath(this.paths, records, places, facts, trace));
                this.limits(trace, limits, seen);
            }
        }
        const support = facts.pool.run(rights);
        return new UseRights(support, facts.pool.run(limits));
    }

    forOperation(this: mut<UseEvidence>, records: Records, facts: mut<Facts>, places: mut<List<NewPlace>>,
        operation: OperationId, order: uint32): UseRights {
        const rows = this.operations.lookup(operation.position, order);
        return this.publish(records, facts, places, rows);
    }

    forAction(this: mut<UseEvidence>, records: Records, facts: mut<Facts>, places: mut<List<NewPlace>>,
        point: uint32, use: OperandUse): UseRights {
        const subject = use.subject;
        let rows: uint32 | null = null;
        if (is<Id<Place>>(subject)) {
            const count = records.body.placeCount();
            if (subject.position < count) {
                const root = records.body.place(subject).root;
                if (is<Id<Slot>>(root)) rows = this.actions.lookup(point, root.position);
            } else {
                const slot = rowAt(places, subject.position - count).slot;
                rows = this.actions.lookup(point, slot.position);
            }
        }
        else if (is<Id<Slot>>(subject)) rows = this.actions.lookup(point, subject.position);
        return this.publish(records, facts, places, rows);
    }

    forLive(this: mut<UseEvidence>, records: Records, facts: mut<Facts>, places: mut<List<NewPlace>>,
        operation: OperationId, slot: SlotId): UseRights {
        const rows = this.live.lookup(operation.position, slot.position);
        return this.publish(records, facts, places, rows);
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

function link(ledger: Ledger, entry: Entry, required: boolean): Link {
    const grant = entry.status.grant;
    const access = entry.access.changes ? mutablePassing : readPassing;
    if (grant !== null) {
        const op = ledger.body.row(grant).operation;
        if (is<Borrow>(op)) return new Link(op.place, access, grant, required);
        if (is<Pin>(op)) return new Link(op.place, access, grant, required);
    }
    return new Link(ledger.rootOf(entry.region), access, grant, required);
}

function traceCell(ledger: mut<Ledger>, held: Lending, site: Occurrence, cell: RegionId): void {
    const point = ledger.observing;
    if (point === null) return;
    const support = ledger.supportOf(held, cell);
    for (let i: uint32 = 0; i < ledger.supports.entryCount(support); i += 1) {
        const entry = ledger.supports.entryAt(support, i);
        if (entry.status.cut !== null) continue;
        const source = link(ledger, entry, false);
        let found = false;
        const parents = entry.way.through;
        for (let j: uint32 = 0; j < ledger.supports.cells.count(parents); j += 1) {
            const parent = ledger.supports.cells.at(parents, j);
            const required = ledger.supports.cells.contains(entry.way.needs, parent);
            const previous = ledger.supportOf(held, parent);
            for (let k: uint32 = 0; k < ledger.supports.entryCount(previous); k += 1) {
                const item = ledger.supports.entryAt(previous, k);
                if (!ledger.storage.regions.overlaps(item.region, entry.region) || item.status.cut !== null) continue;
                const ancestor = link(ledger, item, required);
                const path = new Trace(site.at, source, ancestor, point);
                ledger.uses.note(site.operation, site.order, path, site.waiting);
                found = true;
            }
        }
        if (!found) ledger.uses.note(site.operation, site.order, new Trace(site.at, source, null, point), site.waiting);
    }
}

export function endUses(ledger: mut<Ledger>, held: Lending, slot: SlotId, cells: IdList<Region>): void {
    if (ledger.observing === null) return;
    const site = new Occurrence(null, slot.position, slot, false);
    for (let i: uint32 = 0; i < cells.count(); i += 1) traceCell(ledger, held, site, cells.at(i));
}

export function liveUses(ledger: mut<Ledger>, held: Lending, slot: SlotId, cell: RegionId): void {
    if (ledger.observing === null) return;
    const site = new Occurrence(ledger.operation(), slot.position, slot, true);
    traceCell(ledger, held, site, cell);
}

function tracePlace(ledger: mut<Ledger>, held: Lending, site: Occurrence, place: PlaceId, use: OperandUse): void {
    const reach = ledger.reach(held, place);
    if (reach === null) return;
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
        const direct = new Link(place, use.access, site.operation, false);
        ledger.uses.note(site.operation, site.order, new Trace(place, direct, null, point), false);
    }
    if (use.action.same(usePut) && !reach.content.owned()) return;
    for (let i: uint32 = 0; i < rowCount(reach.ends); i += 1) {
        const region = rowAt(reach.ends, i).region;
        loansIn(ledger, held, region, cells);
    }
    for (let i: uint32 = 0; i < cells.count(); i += 1) traceCell(ledger, held, site, cells.at(i));
}

export function observe(ledger: mut<Ledger>, held: Lending, operation: OperationId, put: boolean): void {
    if (ledger.observing === null) return;
    const rows = orderedUses(ledger.body, operation);
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const use: OperandUse = rowAt(rows, i);
        if (put !== use.action.same(usePut)) continue;
        const at = use.subject;
        if (is<Id<Place>>(at)) tracePlace(ledger, held, new Occurrence(operation, i, at, false), at, use);
        else if (is<Id<Slot>>(at) && !ledger.storage.bare(at)) {
            const cells = ledger.storage.ofSlot(at);
            const site = new Occurrence(operation, i, at, false);
            for (let j: uint32 = 0; j < cells.count(); j += 1) traceCell(ledger, held, site, cells.at(j));
        }
    }
}
