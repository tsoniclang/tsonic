import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { Edge, wayClosed, wayCompleted, wayEnded, wayFailed } from "../../core/bodies/edge.js";
import {
    Action,
    type ActionId,
    type Always,
    always,
    ByFlag,
    Conditional,
    EndRemaining,
    EnterBody,
    FirstStore,
    Lose,
    ifReady,
    Install,
    LivePath,
    LivePlace,
    Occupied,
    Range,
    Release,
    RemainingParts,
    type Replacement as Presence,
    type ReplacementId,
    reverseDeclaration,
    RunEnd,
    ScopeExit,
    Select,
    Whole,
    type Work,
    descendingIndex,
    Frame,
    FrameDelivery,
    FrameDetails,
    frameError,
    frameExhausted,
    frameRequest,
    frameValue,
    type Answer,
    FailedEnd,
    Impossible,
    Paused,
    Possible,
    Replace,
    Route,
    Shorten,
    Start,
    type StartId,
} from "../../core/bodies/release.js";
import { Widen } from "../../core/operations/build.js";
import {
    Conversion,
    ConversionDetails,
    type Facts,
    OperationFacts,
    type Outcome,
    Use,
    UseDetails,
} from "../../core/bodies/verified.js";
import { endUses, type OperandUse, orderedActionUses, orderedUses } from "../../core/bodies/accesses.js";
import { ClosingBody, Raising, Value, NoSuchOutcome, ResolvedEffect } from "../../core/bodies/ways.js";
import { Advance, Await, Start as Initial, Yield } from "../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../core/operations/operation.js";
import { Call, elementUse } from "../../core/operations/call.js";
import { Pin, Write } from "../../core/operations/transfer.js";
import { type ScopeId } from "../../core/storage/marks.js";
import { ElementStep, FieldStep, Place, type PlaceId, type Step, type Taken } from "../../core/storage/place.js";
import { Run, type VerifiedPool } from "../../core/storage/run.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { temporarySlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Fallible } from "../obligations/fallible.js";
import { NewPlace, Replacement } from "../places/journal.js";
import {
    ForkStep,
    type ListId,
    type ListRow,
    type ListStep,
    noReleases,
    OwnerStep,
    PartStep,
} from "../places/lists.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Holdings, Records } from "../places/records.js";
import type { UseEvidence, UseRights } from "../places/chains.js";
import { dutyNothing, dutyPlain, dutyRelease } from "../state/evidence.js";
import { joined, present, priorWrite, unsure } from "../state/state.js";
import { failedEnd, type Points } from "../state/recording.js";
import { FieldSubject, type Subject, type SubjectId } from "../state/subjects.js";
import { returnOf } from "../state/returns.js";
import { Chain, Cut, Intervals, ReleaseSteps, Section, Suffixes, Tail, WorkAt } from "./sections.js";
import { Changes } from "./changes.js";
import { Groups, Routes, type Transfer } from "./routes.js";
import type { Survivors } from "./suspension.js";

// The fields from the slot to the subject.
function path(records: Records, subject: SubjectId): List<Step> {
    let fields = new IdList<Subject>();
    let at: Subject = records.subjects.at(subject);
    let id = subject;
    while (is<FieldSubject>(at)) {
        fields.append(id);
        id = at.object;
        at = records.subjects.at(id);
    }
    let result = createList<Step>();
    for (let position = fields.count(); position > 0; position -= 1) {
        const field = records.subjects.at(fields.at(position - 1));
        if (is<FieldSubject>(field)) {
            appendRow<Step>(result, new FieldStep(field.position, field.type));
        }
    }
    return move(result);
}

function retainIndex(step: Step, seen: mut<PairIndex>, indices: mut<IdList<Slot>>): void {
    let slot: SlotId | null = null;
    if (is<ElementStep>(step) && is<Id<Slot>>(step.index)) {
        slot = step.index;
    }
    if (slot !== null && seen.insert(slot.position, 0, 1) === null) {
        indices.append(slot);
    }
}

// Narrowing can remove alternatives before another Widen adds more.
// Closed unions are flat and sorted by type id. Read each side once.
function conversion(records: Records, facts: mut<Facts>, id: OperationId): Id<Conversion> | null {
    const op = records.body.row(id).operation;
    if (!is<Widen>(op)) {
        return null;
    }
    const from = records.evidence.armCount(op.from);
    const to = records.evidence.armCount(op.to);
    let arms = new IdList<TypeRow>();
    let absent = false;
    let payload: TypeId | null = null;
    let count: uint32 = 0;
    let i: uint32 = 0;
    let j: uint32 = 0;
    const incoming: uint32 = from === 0 ? 1 : from;
    const outgoing: uint32 = to === 0 ? 1 : to;
    if (from === 0 && to === 0) {
        arms.append(op.from);
        payload = op.from;
        count = 1;
        i = 1;
    }
    while (i < incoming && j < outgoing) {
        const left = from === 0 ? op.from : records.evidence.arm(op.from, i);
        const right = to === 0 ? op.to : records.evidence.arm(op.to, j);
        if (left.position <= right.position) {
            i += 1;
        }
        if (right.position <= left.position) {
            j += 1;
        }
        if (!left.same(right)) {
            continue;
        }
        arms.append(left);
        if (records.evidence.isAbsence(left)) {
            absent = true;
        } else {
            count += 1;
            payload = left;
        }
    }
    const details = new ConversionDetails(count === 1 ? payload : null, absent, records.body.slot(op.result).content);
    const possible = facts.pool.run(arms);
    return facts.conversions.add(new Conversion(op.from, op.to, possible, details));
}

// Collect the duties of shared departures before publication borrows the records.
export function planPublication(records: mut<Records>, held: mut<Holdings>, reports: mut<Reports>): WorkAt | null {
    let work = new WorkAt(records.points);
    if (!work.collect(records, held, reports)) {
        return null;
    }
    return move(work);
}

export class Publication {
    private readonly records: borrow<Records, records>;
    private readonly work: WorkAt;
    private graph: origins<Routes, records>;
    private facts: mut<Facts, facts>;
    private fallible: mut<Fallible, fallible>;
    private changes: origins<Changes, records>;
    private rights: mut<UseEvidence, rights>;
    private steps: ReleaseSteps;
    private placed: Uint32Vector;
    private pins: PairIndex;
    private points: Uint32Vector;
    private intervals: Intervals;
    private cuts: List<Cut>;
    private failed: Groups<Start>;
    private places: List<NewPlace>;
    homes: List<Slot>;

    constructor(
        records: Records,
        work: owned<WorkAt>,
        facts: mut<Facts>,
        fallible: mut<Fallible>,
        rights: mut<UseEvidence>,
    ) {
        this.rights = rights;
        this.steps = new ReleaseSteps();
        this.records = records;
        this.graph = new Routes(records, new Id<Slot>(records.body.slotCount()), facts);
        this.work = move(work);
        this.pins = new PairIndex();
        this.facts = facts;
        this.fallible = fallible;
        this.changes = new Changes(records);
        this.placed = zeros(records.subjects.count());
        this.points = new Uint32Vector(0xffff_ffff);
        this.intervals = new Intervals();
        this.cuts = createList<Cut>();
        this.failed = new Groups<Start>(records.body.scopeCount());
        this.places = createList<NewPlace>();
        this.homes = createList<Slot>();
    }

    private place(this: mut<Publication>, subject: SubjectId): PlaceId {
        const known = this.placed.at(subject.position);
        if (known !== 0) {
            return new Id<Place>(known - 1);
        }
        const id = this.records.body.placeCount() + rowCount(this.places);
        const steps = path(this.records, subject);
        const slot = this.records.subjects.root(subject);
        appendRow(this.places, new NewPlace(slot, move(steps), this.records.subjects.type(subject)));
        this.placed.replace(subject.position, id + 1);
        this.changes.associate(id, subject);
        return new Id<Place>(id);
    }

    private failure(this: mut<Publication>, section: Section, id: ActionId, suffix: ActionId | null): Answer {
        const target = section.failure;
        if (target === null) {
            throw new Error("No transfer for a fallible end");
        }
        const context = this.graph.actionContext(this.facts, section.point);
        const start = this.facts.starts.add(new Start(new FailedEnd(id), context.waiting, context.closing));
        this.failed.add(section.scope.position, start);
        const route = new Id<Route>(this.graph.count() + rowCount(this.cuts));
        const chain = section.crosses
            ? this.intervals.enter(section.scope, suffix, section.outside)
            : new Chain(suffix, section.outside.link);
        appendRow(this.cuts, new Cut(chain, target, start));
        return new Possible(route);
    }

    private action(this: mut<Publication>, section: Section, work: Work, tail: Tail, canFail: boolean): ActionId {
        const id = new Id<Action>(this.facts.actions.count());
        const failure: Answer = canFail
            ? this.failure(section, id, tail.failed)
            : new Impossible(
                  this.facts.proofs.add(is<Install | Select>(work) ? new NoSuchOutcome() : new ResolvedEffect()),
              );
        const changes = this.changes.atAction(this.facts, section.point, id, work, this.work);
        this.points.append(section.point);
        return this.facts.actions.add(new Action(section.scope, work, tail.normal, failure, changes));
    }

    private release(this: mut<Publication>, section: Section, row: Release, tail: Tail, fails: boolean): ActionId {
        // A replacement of an indexed part ends at its own Install. Only
        // the published owner paths can recur across different departures.
        const first = this.records.body.placeCount();
        if (row.place.position >= first) {
            const slot = rowAt(this.places, row.place.position - first).slot;
            const evidence = this.rights.endEvidence(section.point, slot);
            const context = this.graph.actionContext(this.facts, section.point);
            const clears = this.changes.cleared(section.point, row.place.position) !== null;
            const continuation = this.steps.continuation(section, context, tail, fails);
            const known = this.steps.claim(row, clears, evidence, continuation, this.facts.actions.count());
            if (known !== null) {
                this.changes.reuse(this.facts, section.point, known);
                return known;
            }
        }
        const step = this.facts.releases.add(row);
        return this.action(section, new RunEnd(step), tail, fails);
    }

    private end(this: mut<Publication>, section: Section, row: OwnerStep | PartStep, tail: Tail): ActionId {
        let release: Release;
        let fails: boolean;
        if (is<OwnerStep>(row)) {
            const subject = row.subject;
            const type = this.records.subjects.type(subject);
            const plain = this.records.subjects.lenient(subject).same(dutyPlain);
            const place = this.place(subject);
            const guard: ByFlag | Always = row.flagged ? new ByFlag(this.changes.flag(subject)) : always;
            release = new Release(place, guard, plain, row.construction);
            const root = this.records.subjects.root(subject);
            fails = this.records.subjects.slot(root).same(subject)
                ? this.fallible.slot(root)
                : this.fallible.type(type);
        } else {
            const type = this.records.body.place(row.place).type;
            release = new Release(row.place, always, row.plain, false);
            fails = this.fallible.type(type);
        }
        return this.release(section, release, tail, fails);
    }

    // A failing end has consumed its duty. It never returns to the
    // Select that invoked this arm, even if its normal end would.
    private step(this: mut<Publication>, section: Section, memo: mut<Suffixes>, row: ListStep, tail: Tail): ActionId {
        const lost = memo.lost;
        if (lost !== null && is<OwnerStep>(row) && this.records.subjects.slot(lost).same(row.subject)) {
            const slot = this.records.body.slot(lost);
            const work = new Lose(new Value(lost, slot.type, slot.content));
            const fails = this.fallible.slot(lost);
            if (!row.flagged) {
                return this.action(section, work, tail, fails);
            }
            const yes = this.action(section, work, new Tail(null, tail.failed), fails);
            const guard = new Select(this.changes.flag(row.subject), yes, null);
            return this.action(section, guard, tail, false);
        }
        if (!is<ForkStep>(row)) {
            return this.end(section, row, tail);
        }
        const arm = new Tail(null, tail.failed);
        const yes = this.sequence(section, memo, row.first, arm);
        const no = this.sequence(section, memo, row.second, arm);
        const choice = new Select(this.changes.flag(row.flag), yes, no);
        return this.action(section, choice, tail, false);
    }

    private sequence(
        this: mut<Publication>,
        section: Section,
        memo: mut<Suffixes>,
        list: ListId,
        tail: Tail,
    ): ActionId | null {
        if (list.same(noReleases())) {
            return tail.normal;
        }
        const key = memo.key(tail);
        const known = memo.at(list, key);
        if (known !== null) {
            return known;
        }
        let stack = new IdList<ListRow>();
        let at = list;
        while (!at.same(noReleases())) {
            stack.append(at);
            const rest = this.records.lists.at(at).rest;
            if (rest === null) {
                throw new Error("Unterminated release list");
            }
            at = rest;
        }
        let rest = tail;
        while (stack.count() !== 0) {
            const id = stack.pop();
            const step = this.records.lists.at(id).step;
            if (step === null) {
                throw new Error("Missing release step");
            }
            const row: ListStep = this.records.lists.step(step);
            const normal = this.step(section, memo, row, rest);
            memo.add(id, key, normal);
            if (stack.count() === 0) {
                return normal;
            }
            const same =
                rest.normal === null ? rest.failed === null : rest.failed !== null && rest.normal.same(rest.failed);
            const failed =
                same || section.failure === null
                    ? normal
                    : this.step(section, memo, row, new Tail(rest.failed, rest.failed));
            rest = new Tail(normal, failed);
        }
        throw new Error("Missing first end");
    }

    private section(t: Transfer, scope: ScopeId, key: uint32, rest: Chain): Section {
        const target = this.work.failure(t.point, key);
        if (target !== null) {
            const route = this.graph.transfer(target);
            return new Section(t.point, scope, route, this.intervals.chain(route.position), key !== 0);
        }
        // A second failure on an error route replaces the error in place.
        const reason = t.reason;
        const failing = is<Raising>(reason) || (is<ClosingBody>(reason) && reason.error !== null);
        const route = failing ? this.graph.transfer(t.point) : null;
        return new Section(t.point, scope, route, rest, key !== 0);
    }

    // Reserve each frame guard before actions can fill or drain the
    // subject. A finalizer may have a different old state at each start.
    private frameWrites(this: mut<Publication>, survivors: Survivors): void {
        if (this.work.storeCount() === 0 || !this.records.evidence.form().waits) {
            return;
        }
        let live = new PairIndex();
        const points: borrow<Points> = this.records.points;
        for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
            const t = this.graph.at(i);
            if (is<Paused>(t.to)) {
                const before = points.from(points.predecessor(t.point, 0));
                for (let at = survivors.firstAt(before); at !== 0; at = survivors.afterAt(at)) {
                    live.insert(survivors.slotAt(at).position, 0, 1);
                }
            }
        }
        if (live.count() === 0) {
            return;
        }
        let writes = new PairIndex();
        let rows = createList<Replacement>();
        let roots = new IdList<Slot>();
        for (let i: uint32 = 0; i < this.work.storeCount(); i += 1) {
            const row = this.work.stored(i);
            const op = this.records.body.row(row.operation).operation;
            if (!is<Write>(op)) {
                throw new Error("Missing frame write");
            }
            const root = this.records.body.place(op.place).root;
            if (!is<Id<Slot>>(root) || live.lookup(root.position, 0) === null) {
                continue;
            }
            const prior = writes.insert(row.operation.position, 0, rowCount(rows));
            if (prior === null) {
                appendRow(rows, row);
                roots.append(root);
            } else {
                const old = rowAt(rows, prior);
                const state = joined(old.before, row.before);
                exchangeRow(rows, prior, new Replacement(row.operation, row.releases, state, row.subject));
            }
        }
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            const row = rowAt(rows, i);
            const answer = this.occupancy(row, roots.at(i));
            this.facts.frameWrites.insert(row.operation.position, 0, answer.position);
        }
    }

    private occupancy(this: mut<Publication>, old: Replacement, root: SlotId): ReplacementId {
        if (!present(old.before)) {
            return this.facts.replacements.add(new FirstStore());
        }
        const parts = this.facts.parts.add(new RemainingParts(root, new Whole(), reverseDeclaration));
        const occupied = this.facts.replacements.add(new Occupied(parts));
        const subject = old.subject;
        if (subject === null || !unsure(old.before)) {
            return occupied;
        }
        const vacant = this.facts.replacements.add(new FirstStore());
        return this.facts.replacements.add(new Conditional(this.changes.flag(subject), occupied, vacant));
    }

    private install(this: mut<Publication>, t: Transfer, start: StartId, site: Replace): ActionId | null {
        const op = this.records.body.row(site.write).operation;
        if (!is<Write>(op)) {
            throw new Error("Replacement without Write");
        }
        const root = this.records.body.place(op.place).root;
        if (!is<Id<Slot>>(root)) {
            throw new Error("Write to constant");
        }
        const old = this.work.replacement(this.records.points, t.point);
        // A single write can have several settled starts in a finalizer.
        // OR their history without changing any start's current occupancy.
        if (priorWrite(old.before)) {
            this.facts.priorWrites.insert(site.write.position, 0, 1);
        }
        const list = old.releases;
        const stored = this.facts.frameWrites.lookup(site.write.position, 0);
        if (stored !== null) {
            const previous = this.facts.replacements.at(new Id<Presence>(stored));
            if (is<Conditional>(previous)) {
                this.changes.observe(t.point, previous.flag);
            }
        }
        const answer = this.occupancy(old, root);
        const prior = this.facts.replacements.at(answer);
        if (is<Conditional>(prior)) {
            this.changes.observe(t.point, prior.flag);
        }
        this.facts.replaced.exchange(start, answer);
        const scope = this.records.body.slot(root).scope;
        const section = this.section(t, scope, 0, new Chain(null, 0));
        const work = new Install(site.write, op.value, op.place);
        const install = this.action(section, work, new Tail(null, null), false);
        const outside = section.outside.head;
        const failed = outside === null ? install : this.action(section, work, new Tail(outside, outside), false);
        let memo = new Suffixes(null);
        return this.sequence(section, memo, list, new Tail(install, failed));
    }

    private close(this: mut<Publication>, t: Transfer, id: OperationId, rest: Chain): ActionId | null {
        const op = this.records.body.row(id).operation;
        // A synchronous request takes the item before the producer can be closed.
        if (is<Yield>(op) && !this.records.evidence.form().waits) {
            return rest.head;
        }
        const value: Taken | null = is<Await>(op)
            ? op.task
            : is<Yield>(op)
              ? op.value
              : is<Advance>(op)
                ? op.source
                : null;
        if (!is<Id<Slot>>(value)) {
            return rest.head;
        }
        const subject = this.records.subjects.slot(value);
        // Await and Advance transferred the request to the frame. Closing always ends
        // that request, even when its result would require an explicit finish.
        const duty = is<Yield>(op) ? this.records.subjects.lenient(subject) : dutyRelease;
        if (duty.same(dutyNothing)) {
            return rest.head;
        }
        const place = this.place(subject);
        const slot = this.records.body.slot(value);
        const release = new Release(place, is<Yield>(op) ? ifReady : always, duty.same(dutyPlain), false);
        const section = this.section(t, slot.scope, 0, rest);
        const fails = this.fallible.slot(value);
        return this.release(section, release, new Tail(rest.head, section.outside.head), fails);
    }

    private shorten(this: mut<Publication>, t: Transfer, id: OperationId): ActionId {
        const op = this.records.body.row(id).operation;
        if (!is<Call>(op)) {
            throw new Error("Shorten without a call");
        }
        const target = elementUse(op.target);
        if (target === null || !target.use.releases) {
            throw new Error("No range to end");
        }
        const type = this.records.evidence.element(target.type);
        const slot = this.records.body.taken(this.records.body.at(op.inputs, 0));
        if (!is<Id<Slot>>(slot)) {
            throw new Error("No collection for a shortening");
        }
        const section = this.section(t, this.records.body.slot(slot).scope, 0, new Chain(null, 0));
        const parts = this.facts.parts.add(new RemainingParts(slot, new Range(id), descendingIndex));
        const fails = this.records.body.rows.joinedRange(id) || (type !== null && this.fallible.type(type));
        return this.action(section, new EndRemaining(parts), new Tail(null, section.outside.head), fails);
    }

    private chain(this: mut<Publication>, t: Transfer): Chain {
        let rest = new Chain(null, 0);
        for (let at = this.work.first(t.point); at !== 0; at = this.work.next(at)) {
            const row = this.work.scope(at);
            const section = this.section(t, row.scope, row.scope.position + 1, rest);
            const tail = new Tail(rest.head, section.outside.head);
            const loss =
                this.records.points.phase(t.point) === failedEnd && this.records.returns.loses(row.edge.operation);
            const exit = loss ? returnOf(this.records.body, row.edge.operation) : null;
            let memo = new Suffixes(exit === null ? null : exit.value);
            const first = this.sequence(section, memo, row.releases, tail);
            rest = this.intervals.enter(row.scope, first, rest);
        }
        const start = t.start;
        if (start === null) {
            return rest;
        }
        const site = this.facts.starts.at(start).site;
        if (is<Replace>(site)) {
            return new Chain(this.install(t, start, site), rest.link);
        }
        if (is<Edge>(site) && site.way.same(wayClosed)) {
            return new Chain(this.close(t, site.operation, rest), rest.link);
        }
        if (is<Shorten>(site)) {
            return new Chain(this.shorten(t, site.call), rest.link);
        }
        return rest;
    }

    // The walk distinguishes an error in an ordinary departure from an
    // error during unwinding. The latter reuses the pending error route.
    private chains(this: mut<Publication>): void {
        for (let pass: uint32 = 0; pass < 2; pass += 1) {
            for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
                const t = this.graph.at(i);
                const failure = this.records.points.phase(t.point) === failedEnd;
                if (failure !== (pass === 0)) {
                    continue;
                }
                const chain = this.chain(t);
                this.intervals.record(i, chain);
            }
        }
    }

    private routes(this: mut<Publication>): void {
        for (let i: uint32 = 0; i < this.facts.starts.count(); i += 1) {
            this.facts.spans.append(new Run<ScopeExit, VerifiedPool>(0, 0));
            this.facts.replaced.append(null);
        }
        this.chains();
        for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
            const t = this.graph.at(i);
            const chain = this.intervals.chain(i);
            if (t.start !== null) {
                const spans = this.intervals.spans(this.facts, this.graph, i, t.start, chain);
                this.facts.spans.exchange(t.start, spans);
            }
            this.facts.routes.add(new Route(t.reason, chain.head, t.to));
            this.facts.arrivals.append(t.arrival);
        }
        for (let i: uint32 = 0; i < rowCount(this.cuts); i += 1) {
            const cut: Cut = rowAt(this.cuts, i);
            const outside = this.graph.at(cut.outside.position);
            const spans = this.intervals.spans(this.facts, this.graph, cut.outside.position, cut.start, cut.chain);
            const answer = new Possible(new Id<Route>(this.graph.count() + i));
            this.facts.answers.append(answer);
            this.facts.spans.append(spans);
            this.facts.replaced.append(null);
            this.facts.routes.add(new Route(outside.reason, cut.chain.head, outside.to));
            this.facts.arrivals.append(outside.arrival);
        }
        this.changes.publish(this.facts, this.graph, this.cuts);
        for (let i: uint32 = 0; i < this.records.body.scopeCount(); i += 1) {
            let all = new IdList<Start>();
            const normal = this.graph.scopes.at(i);
            const failed = this.failed.at(i);
            for (let j: uint32 = 0; j < normal.count(); j += 1) {
                all.append(normal.at(j));
            }
            for (let j: uint32 = 0; j < failed.count(); j += 1) {
                all.append(failed.at(j));
            }
            this.facts.boundaries.append(this.facts.pool.run(all));
        }
    }

    // The supplying chain can name a local reachable only through a field
    // of a live loan. Keep the actual backing and the saved projection.
    private retain(evidence: UseRights, pending: mut<IdList<Slot>>, indices: mut<IdList<Slot>>): void {
        const body: borrow<Body> = this.records.body;
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < evidence.support.count; i += 1) {
            let id = this.facts.pool.at(evidence.support, i);
            const place = this.facts.supports.at(id).backing;
            if (place.position >= body.placeCount()) {
                pending.append(rowAt(this.places, place.position - body.placeCount()).slot);
            } else {
                const source = body.place(place);
                const root = source.root;
                if (is<Id<Slot>>(root)) {
                    pending.append(root);
                }
                for (let j: uint32 = 0; j < source.steps.count; j += 1) {
                    const step = body.step(body.at(source.steps, j));
                    retainIndex(step, seen, indices);
                }
            }
            while (true) {
                const support = this.facts.supports.at(id);
                const path = support.through;
                for (let k: uint32 = 0; k < path.count; k += 1) {
                    const step = body.step(this.facts.pool.at(path, k));
                    retainIndex(step, seen, indices);
                }
                const parent = support.parent;
                if (parent === null) {
                    break;
                }
                id = parent;
            }
        }
        for (let i: uint32 = 0; i < indices.count(); i += 1) {
            pending.append(indices.at(i));
        }
    }

    private live(
        this: mut<Publication>,
        survivors: Survivors,
        id: OperationId,
        before: uint32 | null,
    ): Run<LivePlace, VerifiedPool> {
        let rows = new IdList<LivePlace>();
        const op = this.records.body.row(id).operation;
        const first = before === null ? survivors.first(id.position) : survivors.firstAt(before);
        if (first === 0) {
            return this.facts.pool.run(rows);
        }
        let pending = new IdList<Slot>();
        let seen = new PairIndex();
        if (before === null) {
            for (let at = first; at !== 0; at = survivors.after(at)) {
                pending.append(survivors.slot(at));
            }
        } else {
            for (let at = first; at !== 0; at = survivors.afterAt(at)) {
                pending.append(survivors.slotAt(at));
            }
        }
        for (let i: uint32 = 0; i < pending.count(); i += 1) {
            const slot = pending.at(i);
            if (seen.insert(slot.position, 0, 1) !== null) {
                continue;
            }
            if (is<Await>(op) && is<Id<Slot>>(op.task) && op.task.same(slot)) {
                continue;
            }
            if (is<Advance>(op) && op.source.same(slot)) {
                continue;
            }
            if (is<Yield>(op) && is<Id<Slot>>(op.value) && op.value.same(slot)) {
                continue;
            }
            const subject = this.records.subjects.slot(slot);
            const place = this.place(subject);
            const owner = !this.records.subjects.duty(subject).same(dutyNothing);
            const evidence =
                before === null
                    ? this.rights.forLive(this.facts, id, slot)
                    : this.rights.forLiveAt(this.records, this.facts, this.places, before, slot);
            let indices = new IdList<Slot>();
            this.retain(evidence, pending, indices);
            const stable = this.pins.lookup(slot.position, 0) !== null;
            const detail = new LivePath(evidence.support, this.facts.pool.run(indices), evidence.until, stable);
            rows.append(this.facts.live.add(new LivePlace(place, owner, null, detail)));
        }
        return this.facts.pool.run(rows);
    }

    private home(this: mut<Publication>, id: OperationId, value: Taken): SlotId {
        if (is<Id<Slot>>(value)) {
            return value;
        }
        const reserved: uint32 = this.graph.needsError ? 1 : 0;
        const position = this.records.body.slotCount() + reserved + rowCount(this.homes);
        const type = this.records.evidence.constantType(value);
        const scope = this.graph.scopeOf(id);
        appendRow(this.homes, new Slot(temporarySlot, type, ownedPassing, null, scope));
        return new Id<Slot>(position);
    }

    private frame(this: mut<Publication>, t: Transfer, pause: Paused, live: Run<LivePlace, VerifiedPool>): void {
        const id = pause.point;
        const op = this.records.body.row(id).operation;
        const starts = this.graph.operations.at(id.position);
        const waiting = this.graph.context(t.point).waiting;
        const request = is<Initial>(op) || is<Yield>(op);
        let deliveries = new IdList<FrameDelivery>();
        let close: StartId | null = null;
        for (let j: uint32 = 0; j < starts.count(); j += 1) {
            const at = starts.at(j);
            const start = this.facts.starts.at(at);
            const pending = start.waiting;
            if (waiting === null ? pending !== null : pending === null || !waiting.same(pending)) {
                continue;
            }
            const site = start.site;
            if (!is<Edge>(site)) {
                continue;
            }
            if (site.way.same(wayClosed)) {
                close = at;
            } else if (site.way.same(wayCompleted)) {
                deliveries.append(
                    this.facts.deliveries.add(new FrameDelivery(request ? frameRequest : frameValue, at)),
                );
            } else if (site.way.same(wayFailed)) {
                deliveries.append(this.facts.deliveries.add(new FrameDelivery(frameError, at)));
            } else if (site.way.same(wayEnded)) {
                deliveries.append(this.facts.deliveries.add(new FrameDelivery(frameExhausted, at)));
            }
        }
        if (close === null) {
            throw new Error("No close at suspension");
        }
        const outstanding = is<Await>(op) && is<Id<Slot>>(op.task) ? op.task : is<Advance>(op) ? op.source : null;
        const ready = is<Yield>(op) ? this.home(id, op.value) : null;
        const details = new FrameDetails(outstanding, ready, this.facts.pool.run(deliveries), close);
        const frame = this.facts.frames.add(new Frame(id, live, waiting, details));
        if (!frame.same(pause.frame)) {
            throw new Error("Suspension out of order");
        }
    }

    private uses(this: mut<Publication>, site: OperationId | ActionId, rows: List<OperandUse>): Run<Use, VerifiedPool> {
        let uses = new IdList<Use>();
        for (let j: uint32 = 0; j < rowCount(rows); j += 1) {
            const row: OperandUse = rowAt(rows, j);
            const evidence: UseRights = is<Id<OperationRow>>(site)
                ? this.rights.forOperation(this.records, this.facts, this.places, site, j)
                : this.rights.forAction(this.records, this.facts, this.places, this.points.at(site.position), row);
            const details = new UseDetails(row.recipient, row.access, evidence.support, evidence.until);
            uses.append(this.facts.uses.add(new Use(site, j, row.action, row.subject, details)));
        }
        return this.facts.pool.run(uses);
    }

    private actions(this: mut<Publication>): void {
        for (let i: uint32 = 0; i < this.facts.actions.count(); i += 1) {
            const action = new Id<Action>(i);
            const work = this.facts.actions.at(action).work;
            const place = is<RunEnd>(work) ? this.facts.releases.at(work.step).place : null;
            const rows =
                place !== null && place.position >= this.records.body.placeCount()
                    ? endUses(place)
                    : orderedActionUses(this.records.body, this.facts, action);
            const uses = this.uses(action, rows);
            this.facts.actionUses.append(uses);
        }
    }

    run(this: mut<Publication>, survivors: Survivors, outcomes: List<Outcome>): boolean {
        this.graph.build(this.facts, outcomes);
        // A mixed installation can read the old presence even without an end.
        for (let i: uint32 = 0; i < this.work.storeCount(); i += 1) {
            const store = this.work.stored(i);
            if (store.subject !== null && unsure(store.before)) {
                this.changes.flag(store.subject);
            }
        }
        this.frameWrites(survivors);
        this.routes();
        for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
            const t = this.graph.at(i);
            if (t.start === null) {
                continue;
            }
            this.rights.start(t.point, t.start);
            const site = this.facts.starts.at(t.start).site;
            if (is<EnterBody>(site)) {
                const receiver = this.records.scopes.receiver;
                if (receiver !== null && this.records.subjects.fieldCount(this.records.subjects.slot(receiver)) === 0) {
                    this.facts.receiverCompletions.insert(t.start.position, 0, 1);
                }
            }
            if (!is<Edge>(site) || !site.way.same(wayCompleted)) {
                continue;
            }
            const op = this.records.body.row(site.operation).operation;
            if (is<Write>(op) && this.records.receiverAt(op.place) !== null && this.work.completesReceiver(t.point)) {
                const completion: uint32 = this.work.conditionalReceiver(t.point) ? 2 : 1;
                this.facts.receiverCompletions.insert(t.start.position, 0, completion);
            }
            if (is<Pin>(op)) {
                this.pins.insert(op.result.position, 0, 1);
            }
        }
        for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
            const t = this.graph.at(i);
            const pause = t.to;
            if (!is<Paused>(pause)) {
                continue;
            }
            const points: borrow<Points> = this.records.points;
            const before = points.from(points.predecessor(t.point, 0));
            const live = this.live(survivors, pause.point, before);
            this.frame(t, pause, live);
        }
        for (let i: uint32 = 0; i < this.records.body.operationCount(); i += 1) {
            const id = new Id<OperationRow>(i);
            const starts = this.facts.pool.run(this.graph.operations.at(i));
            const waiting = this.facts.pool.run(this.graph.continuations.at(i));
            const live = this.live(survivors, id, null);
            const rows = orderedUses(this.records.body, id);
            const uses = this.uses(id, rows);
            this.facts.operations.append(new OperationFacts(rowAt(outcomes, i), starts, live, waiting, uses));
            const proof = conversion(this.records, this.facts, id);
            this.facts.conversion.append(proof);
        }
        this.actions();
        return this.graph.needsError;
    }

    finish(this: owned<Publication>): List<NewPlace> {
        const empty = createList<NewPlace>();
        const result = move(this.places);
        this.places = move(empty);
        return move(result);
    }
}
