import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Facts } from "../../core/bodies/verified.js";
import { Support, SupportDetails } from "../../core/bodies/release.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Borrow, Pin } from "../../core/operations/transfer.js";
import { Place, type PlaceId, type Step, TargetStep } from "../../core/storage/place.js";
import { Run } from "../../core/storage/run.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { RegionId } from "../../flow/regions.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { mutablePassing, type PassingMode, readPassing } from "../../types/rows/type-rows.js";
import type { Entry } from "../state/entries.js";
import type { Lending } from "../state/supports.js";
import type { Ledger } from "./access.js";
import { NewPlace } from "./journal.js";
import type { Records } from "./records.js";

export type Path = PlaceId | SlotId;

// A parent points to its child so publication can start at the backing place.
export class Link implements ImplicitlyCopyable {
    readonly place: Path;
    readonly access: PassingMode;
    readonly grant: OperationId | null;
    readonly required: boolean;
    readonly child: uint32 | null;

    constructor(place: Path, access: PassingMode, grant: OperationId | null, required: boolean, child: uint32 | null) {
        this.place = place;
        this.access = access;
        this.grant = grant;
        this.required = required;
        this.child = child;
    }
}

export class Trace implements ImplicitlyCopyable {
    readonly at: Path;
    readonly root: uint32;
    readonly point: uint32;

    constructor(at: Path, root: uint32, point: uint32) {
        this.at = at;
        this.root = root;
        this.point = point;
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
        if (is<Borrow>(op)) return op.place;
        if (is<Pin>(op)) return op.place;
    }
    return ledger.rootOf(entry.region);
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

export class Chains {
    private links: List<Link>;
    private paths: PairIndex;

    constructor() {
        this.links = createList<Link>();
        this.paths = new PairIndex();
    }

    at(index: uint32): Link { return rowAt(this.links, index); }

    add(this: mut<Chains>, link: Link): uint32 {
        const id = rowCount(this.links);
        appendRow(this.links, link);
        return id;
    }

    // Slot operands have no place row. Intern only slots actually named by a support.
    private place(this: mut<Chains>, records: Records, places: mut<List<NewPlace>>, path: Path): PlaceId {
        if (is<Id<Place>>(path)) return path;
        const next = records.body.rows.places.count() + rowCount(places);
        const before = this.paths.insert(path.position, 0, next);
        if (before !== null) return new Id<Place>(before);
        const slot = records.body.slot(path);
        appendRow(places, new NewPlace(path, createList<Step>(), slot.type));
        return new Id<Place>(next);
    }

    publish(this: mut<Chains>, records: Records, places: mut<List<NewPlace>>, facts: mut<Facts>, trace: Trace): Id<Support> {
        let link = this.at(trace.root);
        const backing = this.place(records, places, link.place);
        let current = new SupportDetails(null, new Run<Step>(0, 0), false);
        while (true) {
            const child = link.child;
            const path = child === null ? trace.at : this.at(child).place;
            const at = this.place(records, places, path);
            const parent = facts.supports.add(new Support(at, backing, link.access, current));
            if (child === null) return parent;
            const required = link.required;
            link = this.at(child);
            current = new SupportDetails(parent, projection(records, facts, link.place), required);
        }
    }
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
        if (visit.current.cell.same(cell)) return true;
        i = visit.previous;
    }
    return false;
}

// Through is transitive. Do not present a grandparent as a separate source.
function indirect(ledger: Ledger, choices: List<Candidate>, candidate: Candidate): boolean {
    for (let j: uint32 = 0; j < rowCount(choices); j += 1) {
        const other = rowAt(choices, j);
        if (other.cell.same(candidate.cell)) continue;
        if (!ledger.supports.cells.contains(other.entry.way.through, candidate.cell)) continue;
        if (!ledger.supports.cells.contains(candidate.entry.way.through, other.cell)) return true;
    }
    return false;
}

function parents(ledger: mut<Ledger>, held: Lending, visits: List<Visit>, at: uint32, result: mut<List<Candidate>>): void {
    const entry = rowAt(visits, at).current.entry;
    const cells = entry.way.through;
    for (let j: uint32 = 0; j < ledger.supports.cells.count(cells); j += 1) {
        const cell = ledger.supports.cells.at(cells, j);
        if (repeated(visits, at, cell)) continue;
        const required = ledger.supports.cells.contains(entry.way.needs, cell);
        const support = ledger.supportOf(held, cell);
        for (let k: uint32 = 0; k < ledger.supports.entryCount(support); k += 1) {
            const other = ledger.supports.entryAt(support, k);
            if (other.status.cut !== null || !ledger.storage.regions.overlaps(entry.region, other.region)) continue;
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

export function collect(ledger: mut<Ledger>, held: Lending, cell: RegionId, roots: mut<List<uint32>>): void {
    const support = ledger.supportOf(held, cell);
    let visits = createList<Visit>();
    for (let i: uint32 = 0; i < ledger.supports.entryCount(support); i += 1) {
        const entry = ledger.supports.entryAt(support, i);
        if (entry.status.cut === null) visit(ledger, visits, new Candidate(cell, entry, false), null);
    }
    for (let i: uint32 = 0; i < rowCount(visits); i += 1) {
        let choices = createList<Candidate>();
        parents(ledger, held, visits, i, choices);
        const before = rowCount(visits);
        for (let j: uint32 = 0; j < rowCount(choices); j += 1) {
            const candidate = rowAt(choices, j);
            if (!indirect(ledger, choices, candidate)) visit(ledger, visits, candidate, i);
        }
        if (rowCount(visits) === before) appendRow(roots, rowAt(visits, i).index);
        ledger.work += rowCount(choices) + 1;
    }
}
