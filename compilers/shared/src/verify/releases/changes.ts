import { Id } from "../../base/identity/id.js";
import { Graph } from "../../base/order/graph.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Cut, WorkAt } from "./sections.js";
import { returnedTo } from "../../core/bodies/inputs.js";
import { Edge, wayCompleted } from "../../core/bodies/edge.js";
import {
    Action,
    type ActionId,
    ByFlag,
    FailedEnd,
    Possible,
    Select,
    Start,
    Flag,
    FlagChange,
    type FlagId,
    Install,
    Lose,
    Route,
    RunEnd,
    type Work,
    type StartId,
} from "../../core/bodies/release.js";
import type { Facts } from "../../core/bodies/verified.js";
import { Value } from "../../core/bodies/ways.js";
import { beforeOperation, enteringBody, failedEnd, type Points, replacing } from "../state/recording.js";
import { Scope } from "../../core/operations/control.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import { CaptureSlot, InputSlot } from "../../core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { Drain, Fill } from "../places/journal.js";
import { ForkStep, type ListStep, OwnerStep } from "../places/lists.js";
import type { Records } from "../places/records.js";
import { incomplete, unsure, whole } from "../state/state.js";
import { ArrivalSubject, FieldSubject, type Subject, type SubjectId } from "../state/subjects.js";
import { Groups, type Routes } from "./routes.js";

function sampled(facts: Facts, work: Work): FlagId | null {
    if (is<Select>(work)) {
        return work.flag;
    }
    if (is<RunEnd>(work)) {
        const when = facts.releases.at(work.step).when;
        if (is<ByFlag>(when)) {
            return when.flag;
        }
    }
    return null;
}

// Inside a transfer a clear can feed a later round, including the
// residual after a failed end. No path from a failure goes through the
// actions it skipped. Each action has an input and an output vertex.
function arm(edges: mut<Graph>, last: Uint32Vector, choice: uint32, head: ActionId | null): void {
    const n = last.count();
    if (head === null) {
        edges.connect(n + choice, choice);
    } else {
        edges.connect(head.position, choice);
        edges.connect(n + choice, n + last.at(head.position));
    }
}

// Each outgoing demand starts at the actual last action before control
// passes to the next point. A failing action with no suffix is itself last.
function resume(after: Graph, point: uint32, last: Uint32Vector, head: ActionId, demand: mut<PairIndex>): void {
    const output = last.count() + last.at(head.position);
    for (let link = after.first(point); link !== 0; link = after.next(link)) {
        demand.insert(output, after.target(link), 1);
    }
}

function residual(facts: Facts, graph: Routes, cuts: List<Cut>, after: Graph, live: mut<Uint32Vector>): void {
    const n = facts.actions.count();
    let edges = new Graph(n + n);
    let demand = new PairIndex();
    let last = zeros(n);
    for (let i: uint32 = 0; i < n; i += 1) {
        const action = facts.actions.at(new Id<Action>(i));
        const work = action.work;
        const flag = sampled(facts, work);
        if (flag !== null) {
            demand.insert(i, flag.position, 1);
        }
        // Tails and both arms are built before their caller.
        const next = action.then;
        const end = next === null ? i : last.at(next.position);
        last.replace(i, end);
        if (next !== null) {
            edges.connect(next.position, n + i);
        }
        if (is<Select>(work)) {
            arm(edges, last, i, work.yes);
            arm(edges, last, i, work.no);
        } else {
            edges.connect(n + i, i);
        }
        const failure = action.failure;
        if (is<Possible>(failure)) {
            const first = facts.routes.at(failure.route).first;
            if (first !== null) {
                edges.connect(first.position, n + i);
            }
        }
    }
    for (let i: uint32 = 0; i < graph.count(); i += 1) {
        const first = facts.routes.at(new Id<Route>(i)).first;
        if (first !== null) {
            resume(after, graph.at(i).point, last, first, demand);
        }
    }
    for (let i: uint32 = 0; i < rowCount(cuts); i += 1) {
        const cut = rowAt(cuts, i);
        const point = graph.at(cut.outside.position).point;
        const suffix = cut.chain.head;
        if (suffix !== null) {
            resume(after, point, last, suffix, demand);
        } else {
            const site = facts.starts.at(cut.start).site;
            if (!is<FailedEnd>(site)) {
                throw new Error("A cleanup cut requires a failed end");
            }
            // The normal tail of this action did not run.
            for (let edge = after.first(point); edge !== 0; edge = after.next(edge)) {
                demand.insert(n + site.action.position, after.target(edge), 1);
            }
        }
    }
    for (let i: uint32 = 0; i < demand.count(); i += 1) {
        const node = demand.leftAt(i);
        const flag = demand.rightAt(i);
        let supplied = false;
        if (node >= n) {
            const rows = facts.actions.at(new Id<Action>(node - n)).changes;
            for (let j: uint32 = 0; j < rows.count; j += 1) {
                const id = facts.pool.at(rows, j);
                const change = facts.changes.at(id);
                if (change.flag.position === flag) {
                    live.replace(id.position, 1);
                    supplied = change.unless === null;
                }
            }
        }
        if (!supplied) {
            for (let link = edges.first(node); link !== 0; link = edges.next(link)) {
                demand.insert(edges.target(link), flag, 1);
            }
        }
    }
}

function freshScope(records: Records, point: uint32): ScopeId | null {
    const points: borrow<Points> = records.points;
    if (points.phase(point) === enteringBody) {
        return rootScope();
    }
    if (points.phase(point) === beforeOperation) {
        const op = records.body.row(new Id<OperationRow>(points.site(point))).operation;
        if (is<Scope>(op)) {
            return op.mark;
        }
    }
    return null;
}

// Reads of one written finalizer share all incoming assignments, even
// when verification can distinguish the saved transfers. Index incoming
// edges by the local site and phase, retaining the actual writing point.
function joinedReads(
    records: Records,
    facts: Facts,
    writes: PairIndex,
    demand: mut<PairIndex>,
    read: mut<Uint32Vector>,
): void {
    const points: borrow<Points> = records.points;
    if (!points.hasFrames()) {
        return;
    }
    let incoming = new Graph(points.count());
    for (let i: uint32 = 0; i < points.count(); i += 1) {
        for (let j: uint32 = 0; j < points.incoming(i); j += 1) {
            incoming.connect(points.label(i), points.from(points.predecessor(i, j)));
        }
    }
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < demand.count(); i += 1) {
        const point = demand.leftAt(i);
        const flag = demand.rightAt(i);
        const label = points.label(point);
        if (read.at(flag) !== 0 || seen.insert(label, flag, 1) !== null) {
            continue;
        }
        const scope = freshScope(records, point);
        if (incoming.first(label) === 0 || (scope !== null && scope.same(facts.flags.at(new Id<Flag>(flag)).scope))) {
            read.replace(flag, 1);
            continue;
        }
        for (let edge = incoming.first(label); edge !== 0; edge = incoming.next(edge)) {
            const from = incoming.target(edge);
            const supply = writes.lookup(from, flag);
            if (supply === null || supply === 0) {
                demand.insert(from, flag, 1);
            }
        }
    }
}

// Two writes have to occur on one path. Search backwards
// from each retained write, stopping at a fresh activation. An edge back
// to the starting write counts, two unrelated exits do not.
function repeated(records: Records, facts: Facts, writes: PairIndex): Uint32Vector {
    const points: borrow<Points> = records.points;
    let found = zeros(facts.flags.count());
    let pending = new PairIndex();
    for (let i: uint32 = 0; i < writes.count(); i += 1) {
        pending.insert(writes.leftAt(i), writes.rightAt(i), 1);
    }
    for (let i: uint32 = 0; i < pending.count(); i += 1) {
        const point = pending.leftAt(i);
        const flag = pending.rightAt(i);
        const scope = freshScope(records, point);
        if (found.at(flag) !== 0 || (scope !== null && scope.same(facts.flags.at(new Id<Flag>(flag)).scope))) {
            continue;
        }
        for (let j: uint32 = 0; j < points.incoming(point); j += 1) {
            const from = points.from(points.predecessor(point, j));
            if (writes.lookup(from, flag) !== null) {
                found.replace(flag, 1);
                break;
            }
            pending.insert(from, flag, 1);
        }
    }
    return move(found);
}

function assignment(records: Records, facts: mut<Facts>, read: Uint32Vector, again: Uint32Vector): void {
    let entered = zeros(records.body.scopeCount());
    for (let i: uint32 = 0; i < records.points.count(); i += 1) {
        const scope = freshScope(records, i);
        if (scope !== null) {
            entered.replace(scope.position, 1);
        }
    }
    for (let i: uint32 = 0; i < facts.flags.count(); i += 1) {
        const scope = facts.flags.at(new Id<Flag>(i)).scope;
        if (entered.at(scope.position) === 0) {
            continue;
        }
        if (read.at(i) === 0) {
            facts.guardProofs.insert(i, 1, 1);
        }
        if (again.at(i) === 0) {
            facts.guardProofs.insert(i, 2, 1);
        }
    }
}

// Demand is at the entrance to a change group. Its own snapshot cannot
// observe a write in the group. Index only the points that change a guard.
class Samples {
    private demand: PairIndex;
    private heads: PairIndex;
    private clears: PairIndex;
    private groups: List<IdList<FlagChange>>;

    constructor() {
        this.demand = new PairIndex();
        this.heads = new PairIndex();
        this.clears = new PairIndex();
        this.groups = createList<IdList<FlagChange>>();
    }

    private write(this: mut<Samples>, point: uint32, flag: FlagId, id: Id<FlagChange>): void {
        const index = rowCount(this.groups);
        const known = this.heads.insert(point, flag.position, index);
        if (known === null) {
            appendRow(this.groups, new IdList<FlagChange>());
        }
        editRow(this.groups, known ?? index).append(id);
    }

    observe(this: mut<Samples>, point: uint32, flag: FlagId): void {
        this.demand.insert(point, flag.position, 1);
    }

    action(this: mut<Samples>, facts: Facts, point: uint32, work: Work, changes: Run<FlagChange, VerifiedPool>): void {
        const flag = sampled(facts, work);
        if (flag !== null) {
            this.observe(point, flag);
        }
        // Installation supplies the next occupant on both exits.
        // Consumption depends on the actual path through cleanup.
        for (let i: uint32 = 0; i < changes.count; i += 1) {
            const id = facts.pool.at(changes, i);
            if (is<Install>(work)) {
                this.write(point, facts.changes.at(id).flag, id);
            } else {
                this.clears.insert(point, id.position, 1);
            }
        }
    }

    // A retained but conditional change may follow another write without
    // establishing assignment on every path into a later read.
    private retained(facts: Facts, live: Uint32Vector): PairIndex {
        let writes = new PairIndex();
        for (let i: uint32 = 0; i < this.heads.count(); i += 1) {
            const ids: borrow<IdList<FlagChange>> = rowAt(this.groups, this.heads.valueAt(i));
            let kept = false;
            let definite: uint32 = 0;
            for (let j: uint32 = 0; j < ids.count(); j += 1) {
                const id = ids.at(j);
                if (live.at(id.position) !== 0) {
                    kept = true;
                    if (facts.changes.at(id).unless === null) {
                        definite = 1;
                    }
                }
            }
            if (kept) {
                writes.insert(this.heads.leftAt(i), this.heads.rightAt(i), definite);
            }
        }
        for (let i: uint32 = 0; i < this.clears.count(); i += 1) {
            const id = new Id<FlagChange>(this.clears.rightAt(i));
            if (live.at(id.position) !== 0) {
                writes.insert(this.clears.leftAt(i), facts.changes.at(id).flag.position, 0);
            }
        }
        return move(writes);
    }

    // Install commits on both the normal and failed old end. Its write
    // supersedes any earlier clear of that place in this replacement.
    private supply(this: mut<Samples>, facts: Facts, point: uint32, flag: uint32, live: mut<Uint32Vector>): boolean {
        const index = this.heads.lookup(point, flag);
        if (index === null) {
            return false;
        }
        const ids: borrow<IdList<FlagChange>> = rowAt(this.groups, index);
        let definite = false;
        for (let i: uint32 = 0; i < ids.count(); i += 1) {
            const id = ids.at(i);
            const change = facts.changes.at(id);
            live.replace(id.position, 1);
            const guard = change.unless;
            if (guard !== null) {
                this.demand.insert(point, guard.position, 1);
            } else {
                definite = true;
            }
        }
        return definite;
    }

    prove(this: mut<Samples>, records: Records, facts: mut<Facts>, graph: Routes, cuts: List<Cut>): void {
        if (facts.changes.count() === 0 || !records.points.predecessors) {
            return;
        }
        for (let i: uint32 = 0; i < facts.changes.count(); i += 1) {
            const id = new Id<FlagChange>(i);
            const change = facts.changes.at(id);
            const at = change.at;
            if (is<Id<Start>>(at)) {
                const answer = facts.answers.at(at);
                if (is<Possible>(answer)) {
                    this.write(graph.at(answer.route.position).point, change.flag, id);
                }
            }
        }
        let live = zeros(facts.changes.count());
        let initial = zeros(facts.flags.count());
        const points: borrow<Points> = records.points;
        let after = new Graph(points.count());
        for (let i: uint32 = 0; i < this.demand.count(); i += 1) {
            const point = this.demand.leftAt(i);
            const flag = this.demand.rightAt(i);
            const entry = freshScope(records, point);
            if (
                points.incoming(point) === 0 ||
                (entry !== null && entry.same(facts.flags.at(new Id<Flag>(flag)).scope))
            ) {
                initial.replace(flag, 1);
                continue;
            }
            for (let j: uint32 = 0; j < points.incoming(point); j += 1) {
                const from = points.from(points.predecessor(point, j));
                // Failure reaches the outside through a cut, bypassing
                // any remaining normal actions of the predecessor.
                if (points.phase(point) !== failedEnd) {
                    after.connect(from, flag);
                }
                if (!this.supply(facts, from, flag, live)) {
                    this.demand.insert(from, flag, 1);
                }
            }
        }
        residual(facts, graph, cuts, after, live);
        const writes = this.retained(facts, live);
        joinedReads(records, facts, writes, this.demand, initial);
        const again = repeated(records, facts, writes);
        assignment(records, facts, initial, again);
        for (let i: uint32 = 0; i < live.count(); i += 1) {
            if (live.at(i) === 0) {
                facts.guardProofs.insert(i, 0, 1);
            }
        }
    }
}

// An arrival bit changes on the first fill of either field, never on an
// occupied replacement. The two directional tests use the same old state.
export class Changes {
    private readonly records: borrow<Records, records>;
    private flags: PairIndex;
    private samples: Samples;
    private groups: Groups<FlagChange>;
    private paths: PairIndex;
    private branches: Groups<Subject>;

    constructor(records: Records) {
        this.records = records;
        this.flags = new PairIndex();
        this.samples = new Samples();
        this.groups = new Groups<FlagChange>(records.subjects.count());
        this.branches = new Groups<Subject>(records.subjects.count());
        this.paths = new PairIndex();
        for (let i: uint32 = 0; i < records.lists.steps(); i += 1) {
            const step = records.lists.step(new Id<ListStep>(i));
            if (is<ForkStep>(step)) {
                this.flag(step.flag);
            }
            if (is<OwnerStep>(step) && step.flagged) {
                this.flag(step.subject);
            }
        }
    }

    observe(this: mut<Changes>, point: uint32, flag: FlagId): void {
        this.samples.observe(point, flag);
    }

    flag(this: mut<Changes>, subject: SubjectId): FlagId {
        const at = this.flags.count();
        const known = this.flags.insert(subject.position, 0, at);
        if (known !== null) {
            return new Id<Flag>(known);
        }
        const row = this.records.subjects.at(subject);
        if (is<ArrivalSubject>(row)) {
            this.branches.add(row.first.position, subject);
            this.branches.add(row.second.position, subject);
        }
        return new Id<Flag>(at);
    }

    associate(this: mut<Changes>, place: uint32, subject: SubjectId): void {
        this.paths.insert(place, 0, subject.position);
    }

    private add(this: mut<Changes>, facts: mut<Facts>, ids: mut<IdList<FlagChange>>, entry: FlagChange): void {
        const id = facts.changes.add(entry);
        this.groups.add(entry.flag.position, id);
        ids.append(id);
    }

    private put(
        this: mut<Changes>,
        facts: mut<Facts>,
        ids: mut<IdList<FlagChange>>,
        at: StartId | ActionId,
        row: Fill,
    ): void {
        const subject = row.subject;
        const count = this.branches.at(subject.position).count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const bit = this.branches.at(subject.position).at(i);
            const order: Subject = this.records.subjects.at(bit);
            if (!is<ArrivalSubject>(order)) {
                continue;
            }
            const test = unsure(row.before) ? this.flag(subject) : null;
            const flag = this.flag(bit);
            this.add(facts, ids, new FlagChange(at, test, flag, order.second.same(subject)));
        }
        const index = this.flags.lookup(subject.position, 0);
        if (index !== null) {
            this.add(facts, ids, new FlagChange(at, null, new Id<Flag>(index), true));
        }
        // A whole installation supplies every tracked field below it. An
        // arrival bit records constructor order and is not a presence bit.
        if (incomplete(row.before) || this.records.subjects.firstBelow(subject) === null) {
            return;
        }
        let open = new IdList<Subject>();
        open.append(subject);
        while (open.count() !== 0) {
            let child = this.records.subjects.firstBelow(open.pop());
            while (child !== null) {
                if (is<FieldSubject>(this.records.subjects.at(child))) {
                    const field = this.flags.lookup(child.position, 0);
                    if (field !== null) {
                        this.add(facts, ids, new FlagChange(at, null, new Id<Flag>(field), true));
                    }
                    if (this.records.subjects.firstBelow(child) !== null) {
                        open.append(child);
                    }
                }
                child = this.records.subjects.next(child);
            }
        }
    }

    private clear(
        this: mut<Changes>,
        facts: mut<Facts>,
        ids: mut<IdList<FlagChange>>,
        at: StartId | ActionId,
        subject: uint32,
    ): void {
        const index = this.flags.lookup(subject, 0);
        if (index !== null) {
            this.add(facts, ids, new FlagChange(at, null, new Id<Flag>(index), false));
        }
    }

    cleared(point: uint32, place: uint32): uint32 | null {
        const subject = this.paths.lookup(place, 0);
        if (subject === null) {
            return null;
        }
        if (
            this.records.points.phase(point) === replacing &&
            is<FieldSubject>(this.records.subjects.at(new Id<Subject>(subject)))
        ) {
            return null;
        }
        return this.flags.lookup(subject, 0);
    }

    atAction(
        this: mut<Changes>,
        facts: mut<Facts>,
        point: uint32,
        id: ActionId,
        work: Work,
        plan: WorkAt,
    ): Run<FlagChange, VerifiedPool> {
        let ids = new IdList<FlagChange>();
        if (is<RunEnd>(work)) {
            const place = facts.releases.at(work.step).place;
            const index = this.cleared(point, place.position);
            if (index !== null) {
                this.add(facts, ids, new FlagChange(id, null, new Id<Flag>(index), false));
            }
        }
        if (is<Lose>(work) && is<Value>(work.result)) {
            const subject = this.records.subjects.slot(work.result.slot);
            this.clear(facts, ids, id, subject.position);
        }
        if (is<Install>(work)) {
            // Occupancy and arrival use the same pre-store state for every caller.
            const old = plan.replacement(this.records.points, point);
            const subject = old.subject;
            if (subject !== null && (!whole(old.before) || !is<FieldSubject>(this.records.subjects.at(subject)))) {
                this.put(facts, ids, id, new Fill(subject, old.operation, old.before));
            }
        }
        const run = facts.pool.run(ids);
        this.samples.action(facts, point, work, run);
        return run;
    }

    reuse(this: mut<Changes>, facts: Facts, point: uint32, id: ActionId): void {
        const action = facts.actions.at(id);
        this.samples.action(facts, point, action.work, action.changes);
    }

    publish(this: mut<Changes>, facts: mut<Facts>, graph: Routes, cuts: List<Cut>): void {
        let ids = new IdList<FlagChange>();
        for (let i: uint32 = 0; i < this.records.journal.count(); i += 1) {
            const row = this.records.journal.at(i);
            if (!is<Fill | Drain>(row)) {
                continue;
            }
            const op = is<Fill>(row) ? row.operation : row.operation;
            const point = this.records.journal.pointAt(i);
            const starts = graph.operations.at(op.position);
            for (let j: uint32 = 0; j < starts.count(); j += 1) {
                const id = starts.at(j);
                const start = facts.starts.at(id);
                const site = start.site;
                if (!is<Edge>(site)) {
                    continue;
                }
                const wanted = graph.context(point).waiting;
                const active = start.waiting;
                if (wanted === null ? active !== null : active === null || !wanted.same(active)) {
                    continue;
                }
                if (is<Drain>(row)) {
                    const back = returnedTo(this.records.body.row(op).operation);
                    if (
                        site.way.same(wayCompleted) &&
                        back !== null &&
                        this.records.subjects.slot(back).same(row.subject)
                    ) {
                        continue;
                    }
                    this.clear(facts, ids, id, row.subject.position);
                } else if (site.way.same(wayCompleted)) {
                    this.put(facts, ids, id, row);
                }
            }
        }
        for (let i: uint32 = 0; i < this.flags.count(); i += 1) {
            const subject = new Id<Subject>(this.flags.leftAt(i));
            const slot = this.records.body.slot(this.records.subjects.root(subject));
            const present =
                !is<ArrivalSubject>(this.records.subjects.at(subject)) && is<InputSlot | CaptureSlot>(slot.role);
            facts.flags.add(new Flag(slot.scope, present, facts.pool.run(this.groups.at(i))));
        }
        this.samples.prove(this.records, facts, graph, cuts);
    }
}
