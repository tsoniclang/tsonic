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
import type { Span } from "../../source/span.js";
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

    constructor(holder: Holder, start: OperationId, stop: OperationId | null, reports: mut<Reports>, site: Span) {
        const points: borrow<Points> = holder.points;
        let pending = new PairIndex();
        let waits = new PairIndex();
        let seen = new PairIndex();
        let escaped = false;
        let reached = false;
        for (let n = holder.first(start); n !== 0; n = holder.next(n)) {
            pending.insert(holder.point(n), 0, 0);
        }
        for (let i: uint32 = 0; i < pending.count(); i += 1) {
            const at = pending.leftAt(i);
            const stack = pending.rightAt(i);
            const count = points.incoming(at);
            if (!reports.spend(count + 1) && !reports.admitWork(chargeFlow, count + 1, site)) {
                break;
            }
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
    private readonly site: Span;

    constructor(holder: Holder, access: OperationId, field: FieldStep, reports: mut<Reports>, site: Span) {
        this.holder = holder;
        this.access = access;
        this.field = field;
        this.site = site;
        const prior = new Before(holder, access, null, reports, site);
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
    choose(start: OperationId, reports: mut<Reports>): FieldCut | null {
        for (let i: uint32 = 0; i < this.conflicts.count(); i += 1) {
            const id = new Id<OperationRow>(this.conflicts.leftAt(i));
            const cut = this.candidate(id, reports);
            if (cut !== null || reports.stopped()) {
                return move(cut);
            }
        }
        const earlier = new Before(this.holder, start, null, reports, this.site);
        for (let i: uint32 = 0; i < earlier.operations.count() && !reports.stopped(); i += 1) {
            const id = new Id<OperationRow>(earlier.operations.leftAt(i));
            if (this.conflicts.lookup(id.position, 0) === null) {
                const cut = this.candidate(id, reports);
                if (cut !== null) {
                    return move(cut);
                }
            }
        }
        return null;
    }

    private candidate(cut: OperationId, reports: mut<Reports>): FieldCut | null {
        if (this.holder.installs(cut)) {
            return null;
        }
        const prior = new Before(this.holder, cut, cut, reports, this.site);
        if (prior.reached || reports.stopped()) {
            return null;
        }
        for (let i: uint32 = 0; i < this.conflicts.count(); i += 1) {
            const by = new Id<OperationRow>(this.conflicts.leftAt(i));
            if (!by.same(cut)) {
                const path = new Before(this.holder, by, cut, reports, this.site);
                if (reports.stopped() || !path.dominates()) {
                    return null;
                }
            }
        }
        // A use reached through only one arm cannot name a conditional
        // separation. Try an earlier common boundary in that case.
        let reads = new IdList<OperationRow>();
        for (let i: uint32 = 0; i < rowCount(this.holder.reads); i += 1) {
            const row = rowAt(this.holder.reads, i);
            const part = row.field;
            const blocked = part === null || this.fields.lookup(part.position, 0) !== null;
            if (!blocked && part !== null && part.position !== this.field.position) {
                continue;
            }
            const path = new Before(this.holder, row.at, cut, reports, this.site);
            if (reports.stopped()) {
                return null;
            }
            if (row.at.same(this.access) && !path.dominates()) {
                return null;
            }
            if (path.reached || row.at.same(cut)) {
                if (blocked || (path.reached && path.escaped)) {
                    return null;
                }
                reads.append(row.at);
            }
        }
        return new FieldCut(cut, this.holder.root, this.field, move(reads));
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
        const site = ledger.evidence.place(ledger.body.row(read.at).origin);
        const query = new Query(holder, read.at, part, reports, site);
        if (reports.stopped()) {
            return false;
        }
        const by = query.first();
        if (by !== null) {
            const cut = query.choose(by, reports);
            if (reports.stopped()) {
                return false;
            }
            if (cut === null) {
                journal.add(Misuse.plain(issueLOAN02, ledger.evidence.place(ledger.body.row(by).origin), site));
                return true;
            }
            for (let n: uint32 = 0; n < cut.reads.count(); n += 1) {
                covered.insert(cut.reads.at(n).position, part.position, 0);
            }
            cuts.add(move(cut));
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
