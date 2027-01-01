import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Facts } from "../../core/bodies/verified.js";
import { Support, SupportDetails, type Start, type StartId } from "../../core/bodies/release.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Place, type PlaceId, type Step, TargetStep } from "../../core/storage/place.js";
import { Run, type BodyPool, type VerifiedPool } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { type PassingMode } from "../../types/rows/type-rows.js";
import { NewPlace } from "./journal.js";
import type { Records } from "./records.js";
import { IdList } from "../../base/identity/list.js";
import type { OperandUse } from "../../core/bodies/accesses.js";
import { Limits } from "./limits.js";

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

function projection(records: Records, facts: mut<Facts>, path: Path): Run<Step, VerifiedPool> {
    if (!is<Id<Place>>(path)) {
        return new Run<Step, VerifiedPool>(0, 0);
    }
    const steps = records.body.place(path).steps;
    for (let i: uint32 = steps.count; i > 0; i -= 1) {
        if (!is<TargetStep>(records.body.step(records.body.at(steps, i - 1)))) {
            continue;
        }
        const tail = new Run<Step, BodyPool>(steps.first + i, steps.count - i);
        return facts.pool.copyRun(records.body.rows.pool, tail);
    }
    return new Run<Step, VerifiedPool>(0, 0);
}

export class Chains {
    private links: List<Link>;
    private paths: PairIndex;

    constructor() {
        this.links = createList<Link>();
        this.paths = new PairIndex();
    }

    at(index: uint32): Link {
        return rowAt(this.links, index);
    }

    add(this: mut<Chains>, link: Link): uint32 {
        const id = rowCount(this.links);
        appendRow(this.links, link);
        return id;
    }

    // Slot operands have no place row. Intern only slots actually named by a support.
    private place(this: mut<Chains>, records: Records, places: mut<List<NewPlace>>, path: Path): PlaceId {
        if (is<Id<Place>>(path)) {
            return path;
        }
        const next = records.body.rows.places.count() + rowCount(places);
        const before = this.paths.insert(path.position, 0, next);
        if (before !== null) {
            return new Id<Place>(before);
        }
        const slot = records.body.slot(path);
        appendRow(places, new NewPlace(path, createList<Step>(), slot.type));
        return new Id<Place>(next);
    }

    publish(
        this: mut<Chains>,
        records: Records,
        places: mut<List<NewPlace>>,
        facts: mut<Facts>,
        trace: Trace,
    ): Id<Support> {
        let link = this.at(trace.root);
        const backing = this.place(records, places, link.place);
        // A slot from a region names a supporting owner. Interning it above
        // gives it a place id but does not prove where the loan points.
        let parent: Id<Support> | null = null;
        let through = new Run<Step, VerifiedPool>(0, 0);
        let required = false;
        let reborrow = true;
        while (true) {
            const child = link.child;
            const path = child === null ? trace.at : this.at(child).place;
            const at = this.place(records, places, path);
            reborrow = reborrow && is<Id<Place>>(link.place) && link.grant !== null && !required && through.count === 0;
            const current = new SupportDetails(parent, through, required, reborrow);
            parent = facts.supports.add(new Support(at, backing, link.access, current, link.grant));
            if (child === null) {
                return parent;
            }
            required = link.required;
            link = this.at(child);
            through = projection(records, facts, link.place);
        }
    }
}

export class UseRights implements ImplicitlyCopyable {
    readonly support: Run<Support, VerifiedPool>;
    readonly until: Run<Start, VerifiedPool>;

    constructor(support: Run<Support, VerifiedPool>, until: Run<Start, VerifiedPool>) {
        this.support = support;
        this.until = until;
    }
}

export class UseEvidence {
    private rows: List<List<Trace>>;
    private operations: PairIndex;
    private actions: PairIndex;
    private live: PairIndex;
    private published: PairIndex;
    private arrivals: List<List<UseRights>>;
    chains: Chains;
    private limits: Limits;

    constructor() {
        this.rows = createList<List<Trace>>();
        this.operations = new PairIndex();
        this.actions = new PairIndex();
        this.live = new PairIndex();
        this.published = new PairIndex();
        this.arrivals = createList<List<UseRights>>();
        this.chains = new Chains();
        this.limits = new Limits();
    }

    start(this: mut<UseEvidence>, point: uint32, id: StartId): void {
        this.limits.start(point, id);
    }

    note(this: mut<UseEvidence>, operation: OperationId | null, index: uint32, row: Trace, waiting: boolean): void {
        const count = rowCount(this.rows);
        const prior =
            operation === null
                ? this.actions.insert(row.point, index, count)
                : waiting
                  ? this.live.insert(row.point, index, count)
                  : this.operations.insert(operation.position, index, count);
        if (prior === null) {
            appendRow(this.rows, createList<Trace>());
        }
        let traces: mut<List<Trace>> = editRow(this.rows, prior ?? count);
        appendRow(traces, row);
        if (waiting) {
            return;
        }
        let link = this.chains.at(row.root);
        while (true) {
            const child = link.child;
            if (link.required || child === null) {
                this.limits.use(link.grant, row.point);
            }
            if (child === null) {
                break;
            }
            link = this.chains.at(child);
        }
    }

    private publish(
        this: mut<UseEvidence>,
        records: Records,
        facts: mut<Facts>,
        places: mut<List<NewPlace>>,
        index: uint32 | null,
        holder: SlotId | null,
    ): UseRights {
        if (index === null) {
            const first = facts.pool.count();
            return new UseRights(new Run<Support, VerifiedPool>(first, 0), new Run<Start, VerifiedPool>(first, 0));
        }
        let rights = new IdList<Support>();
        let limits = new IdList<Start>();
        let seen = new PairIndex();
        const rows: borrow<List<Trace>> = rowAt(this.rows, index);
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            const trace: Trace = rowAt(rows, i);
            const support = this.chains.publish(records, places, facts, trace);
            if (holder !== null) {
                facts.saved.insert(support.position, holder.position, facts.frames.count());
            }
            rights.append(support);
            let link = this.chains.at(trace.root);
            while (link.child !== null) {
                link = this.chains.at(link.child);
            }
            this.limits.find(records.points, facts, link.grant, trace.point).append(limits, seen);
        }
        const support = facts.pool.run(rights);
        return new UseRights(support, facts.pool.run(limits));
    }

    forOperation(
        this: mut<UseEvidence>,
        records: Records,
        facts: mut<Facts>,
        places: mut<List<NewPlace>>,
        operation: OperationId,
        order: uint32,
    ): UseRights {
        const rows = this.operations.lookup(operation.position, order);
        return this.publish(records, facts, places, rows, null);
    }

    // A row identifies all traces at this use, including their grant limits.
    endEvidence(point: uint32, slot: SlotId): uint32 | null {
        return this.actions.lookup(point, slot.position);
    }

    forAction(
        this: mut<UseEvidence>,
        records: Records,
        facts: mut<Facts>,
        places: mut<List<NewPlace>>,
        point: uint32,
        use: OperandUse,
    ): UseRights {
        const subject = use.subject;
        let rows: uint32 | null = null;
        if (is<Id<Place>>(subject)) {
            const count = records.body.placeCount();
            if (subject.position < count) {
                const root = records.body.place(subject).root;
                if (is<Id<Slot>>(root)) {
                    rows = this.endEvidence(point, root);
                }
            } else {
                const slot = rowAt(places, subject.position - count).slot;
                rows = this.endEvidence(point, slot);
            }
        } else if (is<Id<Slot>>(subject)) {
            rows = this.endEvidence(point, subject);
        }
        return this.publish(records, facts, places, rows, null);
    }

    // A holder can be live on only one arrival at a finalizer. Form the
    // operation union from the traces actually saved on each arrival.
    forLive(facts: mut<Facts>, operation: OperationId, slot: SlotId): UseRights {
        const index = this.published.lookup(operation.position, slot.position);
        if (index === null) {
            return new UseRights(new Run<Support, VerifiedPool>(0, 0), new Run<Start, VerifiedPool>(0, 0));
        }
        const rows: borrow<List<UseRights>> = rowAt(this.arrivals, index);
        let rights = new IdList<Support>();
        let limits = new IdList<Start>();
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            const row: UseRights = rowAt(rows, i);
            for (let j: uint32 = 0; j < row.support.count; j += 1) {
                rights.append(facts.pool.at(row.support, j));
            }
            for (let j: uint32 = 0; j < row.until.count; j += 1) {
                const id = facts.pool.at(row.until, j);
                if (seen.insert(id.position, 0, 1) === null) {
                    limits.append(id);
                }
            }
        }
        const support = facts.pool.run(rights);
        return new UseRights(support, facts.pool.run(limits));
    }

    forLiveAt(
        this: mut<UseEvidence>,
        records: Records,
        facts: mut<Facts>,
        places: mut<List<NewPlace>>,
        point: uint32,
        slot: SlotId,
    ): UseRights {
        const rows = this.live.lookup(point, slot.position);
        const answer = this.publish(records, facts, places, rows, slot);
        if (answer.support.count === 0) {
            return answer;
        }
        const count = rowCount(this.arrivals);
        const prior = this.published.insert(records.points.site(point), slot.position, count);
        if (prior === null) {
            appendRow(this.arrivals, createList<UseRights>());
        }
        let group: mut<List<UseRights>> = editRow(this.arrivals, prior ?? count);
        appendRow(group, answer);
        return answer;
    }
}
