import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { WorkAt } from "./sections.js";
import { returnedTo } from "../../core/bodies/inputs.js";
import { Edge, wayCompleted } from "../../core/bodies/edge.js";
import {
    type ActionId,
    Flag,
    FlagChange,
    type FlagId,
    Install,
    Lose,
    RunEnd,
    type Work,
    type StartId,
} from "../../core/bodies/release.js";
import type { Facts } from "../../core/bodies/verified.js";
import { Value } from "../../core/bodies/ways.js";
import { replacing } from "../state/recording.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import { CaptureSlot, InputSlot } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { Drain, Fill } from "../places/journal.js";
import { ForkStep, type ListStep, OwnerStep } from "../places/lists.js";
import type { Records } from "../places/records.js";
import { incomplete, unsure, whole } from "../state/state.js";
import { ArrivalSubject, FieldSubject, type Subject, type SubjectId } from "../state/subjects.js";
import { Groups, type Routes } from "./routes.js";

// An arrival bit changes on the first fill of either field, never on an
// occupied replacement. The two directional tests use the same old state.
export class Changes {
    private readonly records: borrow<Records, records>;
    private flags: PairIndex;
    private groups: Groups<FlagChange>;
    private paths: PairIndex;
    private branches: Groups<Subject>;

    constructor(records: Records) {
        this.records = records;
        this.flags = new PairIndex();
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
        return facts.pool.run(ids);
    }

    publish(this: mut<Changes>, facts: mut<Facts>, graph: Routes): void {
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
    }
}
