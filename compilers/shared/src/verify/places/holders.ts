import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { zeros, type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { filled } from "../../core/bodies/fillers.js";
import { orderedUses } from "../../core/bodies/uses.js";
import { FieldCut, usePut } from "../../core/bodies/verified.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { FieldStep, Place } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { issueLOAN02 } from "../../diagnostics/codes.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Region, RegionId, Regions } from "../../flow/regions.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { beforeOperation, enteringBody, type Points } from "../state/recording.js";
import type { Ledger } from "./access.js";
import { type Journal, Misuse } from "./journal.js";

// A loan reached through an input right belongs to its backing storage.
// Only an owned aggregate can give up a field at a boundary of this body.
function heldField(ledger: Ledger, cell: RegionId): uint32 | null {
    const regions: borrow<Regions> = ledger.storage.regions;
    let id = cell;
    while (true) {
        const part = regions.at(id);
        const parent = part.parent;
        if (parent === null) {
            return null;
        }
        if (regions.at(parent).parent === null) {
            return part.field() ? part.label : null;
        }
        id = parent;
    }
}

class Access implements ImplicitlyCopyable {
    readonly at: OperationId;
    readonly field: FieldStep | null;

    constructor(at: OperationId, field: FieldStep | null) {
        this.at = at;
        this.field = field;
    }
}

// Follow the same caller on both sides of a finalizer. A reverse walk
// starting in the finalizer has no pending return and can see any caller.
function outer(points: Points, edge: uint32, stack: uint32, waits: mut<PairIndex>): uint32 | null {
    const mate = points.mate(edge);
    if (mate === null) {
        return stack;
    }
    if (mate !== points.from(edge)) {
        const key = waits.count() + 1;
        return waits.insert(mate, stack, key) ?? key;
    }
    if (stack === 0) {
        return 0;
    }
    return waits.leftAt(stack - 1) === mate ? waits.rightAt(stack - 1) : null;
}

// Search only the current installation. A boundary applies before its
// operation. Reaching it again from its own entry means a repeated cut.
class Before {
    readonly operations: PairIndex;
    readonly escaped: boolean;
    readonly reached: boolean;
    readonly cost: uint32;

    constructor(holder: Holder, start: OperationId, stop: OperationId | null) {
        const points: borrow<Points> = holder.points;
        let pending = new PairIndex();
        let waits = new PairIndex();
        let seen = new PairIndex();
        let escaped = false;
        let reached = false;
        let work: uint32 = 0;
        for (let n = holder.first(start); n !== 0; n = holder.next(n)) {
            pending.insert(holder.point(n), 0, 0);
        }
        for (let i: uint32 = 0; i < pending.count(); i += 1) {
            const at = pending.leftAt(i);
            const stack = pending.rightAt(i);
            const count = points.incoming(at);
            work += count + 1;
            if (points.phase(at) === enteringBody || count === 0) {
                escaped = true;
            }
            for (let j: uint32 = 0; j < count; j += 1) {
                const edge = points.predecessor(at, j);
                const next = outer(points, edge, stack, waits);
                if (next === null) {
                    continue;
                }
                const install = points.definition(edge);
                if (install !== null && holder.installs(install)) {
                    escaped = true;
                    continue;
                }
                const from = points.from(edge);
                if (points.phase(from) === beforeOperation) {
                    const op = points.site(from);
                    if (stop !== null && op === stop.position) {
                        reached = true;
                        continue;
                    }
                    seen.insert(op, 0, 0);
                }
                pending.insert(from, next, 0);
            }
        }
        this.operations = move(seen);
        this.reached = reached;
        this.escaped = escaped;
        this.cost = work;
    }

    dominates(): boolean {
        return this.reached && !this.escaped;
    }
}

class Holder {
    readonly points: borrow<Points, ledger>;
    readonly root: SlotId;
    readonly sites: PairIndex;
    readonly conflicts: PairIndex;
    readonly reads: List<Access>;
    private readonly writes: PairIndex;
    private readonly heads: Uint32Vector;

    constructor(ledger: Ledger, root: SlotId) {
        const points: borrow<Points> = ledger.records.points;
        this.points = points;
        this.root = root;
        let conflicts = new PairIndex();
        for (let i: uint32 = 0; i < ledger.brokenFields.count(); i += 1) {
            const cell = new Id<Region>(ledger.brokenFields.leftAt(i));
            if (ledger.rootOf(cell).same(root)) {
                const part = heldField(ledger, cell);
                if (part !== null) {
                    conflicts.insert(ledger.brokenFields.rightAt(i), part, 0);
                }
            }
        }
        this.conflicts = move(conflicts);
        let reads = createList<Access>();
        let writes = new PairIndex();
        let sites = new PairIndex();
        let heads = zeros(ledger.body.operationCount());
        for (let point: uint32 = 0; point < points.count(); point += 1) {
            if (points.phase(point) !== beforeOperation || points.incoming(point) === 0) {
                continue;
            }
            const site = points.site(point);
            const prior = heads.at(site);
            sites.insert(site, point, prior);
            heads.replace(site, sites.count());
            if (prior !== 0) {
                continue;
            }
            const id = new Id<OperationRow>(site);
            const result = filled(ledger.body, ledger.body.row(id).operation);
            if (result !== null && result.same(root)) {
                writes.insert(site, 0, 0);
            }
            const rows = orderedUses(ledger.body, id);
            for (let k: uint32 = 0; k < rowCount(rows); k += 1) {
                const row = rowAt(rows, k);
                const subject = row.subject;
                if (is<Id<Slot>>(subject) && subject.same(root) && !row.action.same(usePut)) {
                    appendRow(reads, new Access(id, null));
                } else if (is<Id<Place>>(subject)) {
                    const place = ledger.body.place(subject);
                    const base = place.root;
                    if (!is<Id<Slot>>(base) || !base.same(root)) {
                        continue;
                    }
                    if (place.steps.count === 0) {
                        if (!row.action.same(usePut)) {
                            appendRow(reads, new Access(id, null));
                        }
                    } else {
                        const step = ledger.body.step(ledger.body.at(place.steps, 0));
                        appendRow(reads, new Access(id, is<FieldStep>(step) ? step : null));
                    }
                }
            }
        }
        this.sites = move(sites);
        this.heads = move(heads);
        this.writes = move(writes);
        this.reads = move(reads);
    }

    first(id: OperationId): uint32 {
        return this.heads.at(id.position);
    }

    next(n: uint32): uint32 {
        return this.sites.valueAt(n - 1);
    }

    point(n: uint32): uint32 {
        return this.sites.rightAt(n - 1);
    }

    installs(id: OperationId): boolean {
        return this.writes.lookup(id.position, 0) !== null;
    }
}

// The search starts from an actual read. Two reads of different values of
// the same variable need not have the same boundary.
class Query {
    private readonly holder: borrow<Holder, holder>;
    private readonly conflicts: PairIndex;
    private readonly fields: PairIndex;
    readonly access: OperationId;
    readonly field: FieldStep;
    work: uint32;

    constructor(holder: Holder, access: OperationId, field: FieldStep) {
        this.holder = holder;
        this.access = access;
        this.field = field;
        const prior = new Before(holder, access, null);
        this.work = prior.cost;
        let conflicts = new PairIndex();
        let fields = new PairIndex();
        for (let i: uint32 = 0; i < holder.conflicts.count(); i += 1) {
            const by = holder.conflicts.leftAt(i);
            const broken = holder.conflicts.rightAt(i);
            if (broken !== field.position && prior.operations.lookup(by, 0) !== null) {
                conflicts.insert(by, 0, 0);
                fields.insert(broken, 0, 0);
            }
        }
        this.conflicts = move(conflicts);
        this.fields = move(fields);
    }

    first(): OperationId | null {
        return this.conflicts.count() === 0 ? null : new Id<OperationRow>(this.conflicts.leftAt(0));
    }

    // A conflict is preferable to an earlier common boundary. Neither a
    // repeated access nor a use already preceding a branch is a safe cut.
    choose(this: mut<Query>, start: OperationId): OperationId | null {
        for (let i: uint32 = 0; i < this.conflicts.count(); i += 1) {
            const id = new Id<OperationRow>(this.conflicts.leftAt(i));
            if (this.possible(id)) {
                return id;
            }
        }
        const earlier = new Before(this.holder, start, null);
        this.work += earlier.cost;
        for (let i: uint32 = 0; i < earlier.operations.count(); i += 1) {
            const id = new Id<OperationRow>(earlier.operations.leftAt(i));
            if (this.conflicts.lookup(id.position, 0) === null && this.possible(id)) {
                return id;
            }
        }
        return null;
    }

    private possible(this: mut<Query>, cut: OperationId): boolean {
        const prior = new Before(this.holder, cut, cut);
        this.work += prior.cost;
        if (prior.reached || this.holder.installs(cut)) {
            return false;
        }
        const read = new Before(this.holder, this.access, cut);
        this.work += read.cost;
        if (!read.dominates()) {
            return false;
        }
        for (let i: uint32 = 0; i < this.conflicts.count(); i += 1) {
            const by = new Id<OperationRow>(this.conflicts.leftAt(i));
            if (!by.same(cut)) {
                const path = new Before(this.holder, by, cut);
                this.work += path.cost;
                if (!path.dominates()) {
                    return false;
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.holder.reads); i += 1) {
            const access = rowAt(this.holder.reads, i);
            const part = access.field;
            if (part === null || this.fields.lookup(part.position, 0) !== null) {
                if (cut.same(access.at)) {
                    return false;
                }
                const later = new Before(this.holder, access.at, cut);
                this.work += later.cost;
                if (later.reached) {
                    return false;
                }
            }
        }
        return true;
    }

    // A read reached through only one arm cannot name a conditional
    // separation. Every read after the cut must name the same field.
    reads(this: mut<Query>, cut: OperationId): IdList<OperationRow> | null {
        let reads = new IdList<OperationRow>();
        for (let i: uint32 = 0; i < rowCount(this.holder.reads); i += 1) {
            const row = rowAt(this.holder.reads, i);
            const part = row.field;
            if (part === null || part.position !== this.field.position) {
                continue;
            }
            const after = new Before(this.holder, row.at, cut);
            this.work += after.cost;
            if (after.reached && after.escaped) {
                return null;
            }
            if (after.reached || row.at.same(cut)) {
                reads.append(row.at);
            }
        }
        return move(reads);
    }
}

function solve(
    ledger: Ledger,
    holder: Holder,
    cuts: mut<Arena<FieldCut>>,
    journal: mut<Journal>,
    reports: mut<Reports>,
): boolean {
    let covered = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(holder.reads); i += 1) {
        const read = rowAt(holder.reads, i);
        const part = read.field;
        if (part === null || covered.lookup(read.at.position, part.position) !== null) {
            continue;
        }
        let query = new Query(holder, read.at, part);
        const by = query.first();
        const site = ledger.evidence.place(ledger.body.row(read.at).origin);
        if (by !== null) {
            const cut = query.choose(by);
            const supplied = cut === null ? null : query.reads(cut);
            if (cut === null || supplied === null) {
                journal.add(Misuse.plain(issueLOAN02, ledger.evidence.place(ledger.body.row(by).origin), site));
                return true;
            }
            for (let n: uint32 = 0; n < supplied.count(); n += 1) {
                covered.insert(supplied.at(n).position, part.position, 0);
            }
            cuts.add(new FieldCut(cut, holder.root, part, move(supplied)));
        }
        const cost = query.work;
        if (!reports.spend(cost) && !reports.admitWork(chargeFlow, cost, site)) {
            return false;
        }
    }
    return true;
}

export function separateFields(ledger: Ledger, journal: mut<Journal>, reports: mut<Reports>): Arena<FieldCut> | null {
    let cuts = new Arena<FieldCut>();
    let roots = new PairIndex();
    for (let i: uint32 = 0; i < ledger.brokenFields.count(); i += 1) {
        const cell = new Id<Region>(ledger.brokenFields.leftAt(i));
        const root = ledger.rootOf(cell);
        const slot = ledger.body.slot(root);
        if (
            !slot.content.owned() ||
            heldField(ledger, cell) === null ||
            ledger.evidence.fieldCount(slot.type) < 2 ||
            roots.insert(root.position, 0, 0) !== null
        ) {
            continue;
        }
        const holder = new Holder(ledger, root);
        if (!solve(ledger, holder, cuts, journal, reports)) {
            return null;
        }
    }
    return move(cuts);
}
