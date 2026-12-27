import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Edge, wayClosed, wayCompleted, wayEnded, wayFailed } from "../../core/bodies/edge.js";
import { Action, type ActionId, type Always, always, ByFlag, Conditional, EndRemaining, FirstStore, type FlagChange, ifReady, Install,
    LivePath, LivePlace, Occupied, Range, Release, RemainingParts, type ReplacementId, reverseDeclaration, RunEnd,
    ScopeExit, Select, Whole, type Work, descendingIndex } from "../../core/bodies/release.js";
import { type Facts, Frame, FrameDelivery, FrameDetails, frameError, frameExhausted, frameRequest, frameValue, OperationFacts,
    type Outcome, type Prefix, Use, UseDetails } from "../../core/bodies/verified.js";
import { endUses, type OperandUse, orderedActionUses, orderedUses } from "../../core/bodies/uses.js";
import { type Answer, type Context, FailedEnd, Impossible, NoSuchOutcome, Paused, Possible, Replace, ResolvedEffect, Route,
    type RouteId, Shorten, Start, type StartId, type WaitingId } from "../../core/bodies/ways.js";
import { Advance, Await, Start as Initial, Yield } from "../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import { FieldStep, Place, type PlaceId, type Step, type Taken } from "../../core/storage/place.js";
import { Run } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Fallible } from "../obligations/fallible.js";
import { Departure, NewPlace, Replacement } from "../places/journal.js";
import { ForkStep, type ListId, type ListRow, type ListStep, noReleases, OwnerStep, PartStep } from "../places/lists.js";
import type { Records } from "../places/records.js";
import type { UseEvidence, UseRights } from "../places/uses.js";
import { dutyNothing, dutyPlain } from "../state/evidence.js";
import { failedEnd, type Points } from "../state/recording.js";
import { FieldSubject, type Subject, type SubjectId } from "../state/subjects.js";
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
        if (is<FieldSubject>(field)) appendRow<Step>(result, new FieldStep(field.position, field.type));
    }
    return move(result);
}

// A cut owns the action suffix still inside this scope and a transfer
// describing the remaining outer scopes. Its owner has already gone.
class Cut implements ImplicitlyCopyable {
    readonly suffix: ActionId | null;
    readonly outside: RouteId;
    readonly start: StartId;

    constructor(suffix: ActionId | null, outside: RouteId, start: StartId) {
        this.suffix = suffix;
        this.outside = outside;
        this.start = start;
    }
}

class Section implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly scope: ScopeId;
    readonly failure: RouteId | null;

    constructor(point: uint32, scope: ScopeId, failure: RouteId | null) {
        this.point = point;
        this.scope = scope;
        this.failure = failure;
    }
}

class WorkAt {
    private exits: List<Departure>;
    private previous: Uint32Vector;
    private heads: Uint32Vector;
    private replacements: PairIndex;
    private failures: PairIndex;

    constructor(records: Records) {
        const points: borrow<Points> = records.points;
        this.heads = zeros(points.count());
        this.previous = new Uint32Vector(0xffff_ffff);
        this.exits = createList<Departure>();
        this.replacements = new PairIndex();
        this.failures = new PairIndex();
        for (let i: uint32 = 0; i < records.journal.count(); i += 1) {
            const row = records.journal.at(i);
            if (!is<Departure>(row) && !is<Replacement>(row)) continue;
            const point = records.journal.pointAt(i);
            if (is<Departure>(row)) {
                this.previous.append(this.heads.at(point));
                appendRow(this.exits, row);
                this.heads.replace(point, rowCount(this.exits));
            } else this.replacements.insert(point, 0, row.releases.position);
        }
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            if (points.phase(i) !== failedEnd) continue;
            const from = points.from(points.predecessor(i, 0));
            this.failures.insert(from, points.failureScope(i), i);
        }
    }

    first(point: uint32): uint32 { return this.heads.at(point); }
    next(entry: uint32): uint32 { return this.previous.at(entry - 1); }
    scope(entry: uint32): Departure { return rowAt(this.exits, entry - 1); }
    replacement(point: uint32): ListId {
        const list = this.replacements.lookup(point, 0);
        if (list === null) throw new Error("Missing occupancy of a write");
        return new Id<ListRow>(list);
    }
    failure(point: uint32, scope: uint32): uint32 | null { return this.failures.lookup(point, scope); }
}

export class Publication {
    private readonly records: borrow<Records, records>;
    private readonly work: WorkAt;
    private readonly graph: borrow<Routes, graph>;
    private readonly outcomes: borrow<List<Outcome>, outcomes>;
    private facts: mut<Facts, facts>;
    private fallible: mut<Fallible, fallible>;
    private changes: origins<Changes, records>;
    private placed: Uint32Vector;
    private points: Uint32Vector;
    private heads: List<ActionId | null>;
    private cuts: List<Cut>;
    private failed: Groups<Start>;
    private places: List<NewPlace>;
    private spans: List<Run<ScopeExit>>;

    constructor(records: Records, graph: Routes, outcomes: List<Outcome>, facts: mut<Facts>, fallible: mut<Fallible>) {
        this.records = records;
        this.graph = graph;
        this.outcomes = outcomes;
        this.work = new WorkAt(records);
        this.facts = facts;
        this.fallible = fallible;
        this.changes = new Changes(records);
        this.placed = zeros(records.subjects.count());
        this.points = new Uint32Vector(0xffff_ffff);
        this.heads = createList<ActionId | null>();
        this.cuts = createList<Cut>();
        this.failed = new Groups<Start>(records.body.scopeCount());
        this.places = createList<NewPlace>();
        this.spans = createList<Run<ScopeExit>>();
    }

    private place(this: mut<Publication>, subject: SubjectId): PlaceId {
        const known = this.placed.at(subject.position);
        if (known !== 0) return new Id<Place>(known - 1);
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
        if (target === null) throw new Error("No transfer for a fallible end");
        const context = this.graph.context(section.point);
        const start = this.facts.starts.add(new Start(new FailedEnd(id), context.waiting, context.closing));
        this.failed.add(section.scope.position, start);
        const route = new Id<Route>(this.graph.count() + rowCount(this.cuts));
        appendRow(this.cuts, new Cut(suffix, target, start));
        return new Possible(route);
    }

    private action(this: mut<Publication>, section: Section, work: Work, next: ActionId | null, canFail: boolean): ActionId {
        const id = new Id<Action>(this.facts.actions.count());
        const failure: Answer = canFail ? this.failure(section, id, next) : new Impossible(this.facts.proofs.add(is<Install | Select>(work) ? new NoSuchOutcome() : new ResolvedEffect()));
        const changes = this.changes.atAction(this.facts, section.point, id, work);
        this.points.append(section.point);
        return this.facts.actions.add(new Action(section.scope, work, next, failure, changes));
    }

    private end(this: mut<Publication>, section: Section, row: OwnerStep | PartStep, next: ActionId | null): ActionId {
        let release: Release;
        let fails: boolean;
        if (is<OwnerStep>(row)) {
            const subject = row.subject;
            const type = this.records.subjects.type(subject);
            const plain = this.records.subjects.lenient(subject).same(dutyPlain);
            const place = this.place(subject);
            const guard: ByFlag | Always = row.flagged ? new ByFlag(this.changes.flag(subject)) : always;
            release = new Release(place, type, guard, plain);
            const root = this.records.subjects.root(subject);
            fails = this.records.subjects.slot(root).same(subject) ? this.fallible.slot(root) : this.fallible.type(type);
        } else {
            const type = this.records.body.place(row.place).type;
            release = new Release(row.place, type, always, row.plain);
            fails = this.fallible.type(type);
        }
        const step = this.facts.releases.add(release);
        return this.action(section, new RunEnd(step), next, fails);
    }

    // A list's links and branches always refer to older rows. Construct
    // this suffix backwards, preserving the local return of each Select.
    private sequence(this: mut<Publication>, section: Section, list: ListId, next: ActionId | null): ActionId | null {
        let stack = new IdList<ListRow>();
        let at = list;
        while (!at.same(noReleases())) {
            stack.append(at);
            const rest = this.records.lists.at(at).rest;
            if (rest === null) throw new Error("Unterminated release list");
            at = rest;
        }
        let result = next;
        while (stack.count() !== 0) {
            const step = this.records.lists.at(stack.pop()).step;
            if (step === null) throw new Error("Missing release step");
            const row: ListStep = this.records.lists.step(step);
            if (is<ForkStep>(row)) {
                const yes = this.sequence(section, row.first, null);
                const no = this.sequence(section, row.second, null);
                const choice = new Select(this.changes.flag(row.flag), yes, no);
                result = this.action(section, choice, result, false);
            } else result = this.end(section, row, result);
        }
        return result;
    }

    private section(point: uint32, scope: ScopeId, key: uint32): Section {
        const target = this.work.failure(point, key);
        if (target !== null) return new Section(point, scope, this.graph.transfer(target));
        const phase = this.records.points.phase(point);
        if (phase === failedEnd) return new Section(point, scope, this.graph.transfer(point));
        return new Section(point, scope, null);
    }

    private occupancy(this: mut<Publication>, list: ListId, root: SlotId): ReplacementId {
        if (list.same(noReleases())) return this.facts.replacements.add(new FirstStore());
        const step = this.records.lists.at(list).step;
        if (step === null) throw new Error("Missing old owner");
        const row: ListStep = this.records.lists.step(step);
        const parts = this.facts.parts.add(new RemainingParts(root, new Whole(), reverseDeclaration));
        const occupied = this.facts.replacements.add(new Occupied(parts));
        if (!is<OwnerStep>(row) || !row.flagged) return occupied;
        const vacant = this.facts.replacements.add(new FirstStore());
        return this.facts.replacements.add(new Conditional(this.changes.flag(row.subject), occupied, vacant));
    }

    private install(this: mut<Publication>, t: Transfer, start: StartId, site: Replace): ActionId | null {
        const op = this.records.body.row(site.write).operation;
        if (!is<Write>(op)) throw new Error("Replacement without Write");
        const root = this.records.body.place(op.place).root;
        if (!is<Id<Slot>>(root)) throw new Error("Write to constant");
        const points: borrow<Points> = this.records.points;
        const before = points.from(points.predecessor(t.point, 0));
        const list = this.work.replacement(before);
        const answer = this.occupancy(list, root);
        this.facts.replaced.exchange(start, answer);
        const scope = this.records.body.slot(root).scope;
        const section = this.section(t.point, scope, 0);
        const install = this.action(section, new Install(site.write, op.value, op.place), null, false);
        return this.sequence(section, list, install);
    }

    private close(this: mut<Publication>, t: Transfer, id: OperationId, next: ActionId | null): ActionId | null {
        const op = this.records.body.row(id).operation;
        const value: Taken | null = is<Await>(op) ? op.task : is<Yield>(op) ? op.value : is<Advance>(op) ? op.source : null;
        if (!is<Id<Slot>>(value)) return next;
        const subject = this.records.subjects.slot(value);
        const place = this.place(subject);
        const slot = this.records.body.slot(value);
        const release = new Release(place, slot.type, is<Yield>(op) ? ifReady : always, false);
        const section = this.section(t.point, slot.scope, 0);
        const step = this.facts.releases.add(release);
        const fails = this.fallible.slot(value);
        return this.action(section, new RunEnd(step), next, fails);
    }

    private chain(this: mut<Publication>, t: Transfer): ActionId | null {
        let next: ActionId | null = null;
        let spans = new IdList<ScopeExit>();
        for (let at = this.work.first(t.point); at !== 0; at = this.work.next(at)) {
            const row = this.work.scope(at);
            const section = this.section(t.point, row.scope, row.scope.position + 1);
            const first = this.sequence(section, row.releases, next);
            if (t.start !== null) spans.append(this.facts.exits.add(new ScopeExit(row.scope, t.start, first, next)));
            next = first;
        }
        let inside = new IdList<ScopeExit>();
        while (spans.count() !== 0) inside.append(spans.pop());
        const run = this.facts.pool.run(inside);
        appendRow(this.spans, run);
        const start = t.start;
        if (start === null) return next;
        this.facts.spans.exchange(start, run);
        const site = this.facts.starts.at(start).site;
        if (is<Replace>(site)) return this.install(t, start, site);
        if (is<Edge>(site) && site.way.same(wayClosed)) return this.close(t, site.operation, next);
        if (is<Shorten>(site)) throw new Error("Missing detached range");
        return next;
    }

    private routes(this: mut<Publication>): void {
        for (let i: uint32 = 0; i < this.facts.starts.count(); i += 1) {
            this.facts.spans.append(new Run<ScopeExit>(0, 0));
            this.facts.replaced.append(null);
        }
        for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
            const t = this.graph.at(i);
            const first = this.chain(t);
            appendRow<ActionId | null>(this.heads, first);
            this.facts.routes.add(new Route(t.reason, first, t.to));
            this.facts.arrivals.append(t.arrival);
        }
        for (let i: uint32 = 0; i < rowCount(this.cuts); i += 1) {
            const cut: Cut = rowAt(this.cuts, i);
            const outside = this.graph.at(cut.outside.position);
            const first = cut.suffix === null ? rowAt(this.heads, cut.outside.position) : cut.suffix;
            const answer = new Possible(new Id<Route>(this.graph.count() + i));
            this.facts.answers.append(answer);
            this.facts.spans.append(new Run<ScopeExit>(0, 0));
            this.facts.replaced.append(null);
            this.facts.routes.add(new Route(outside.reason, first, outside.to));
            this.facts.arrivals.append(outside.arrival);
        }
        this.changes.publish(this.facts, this.graph);
        for (let i: uint32 = 0; i < this.records.body.scopeCount(); i += 1) {
            let all = new IdList<Start>();
            const normal = this.graph.scopes.at(i);
            const failed = this.failed.at(i);
            for (let j: uint32 = 0; j < normal.count(); j += 1) all.append(normal.at(j));
            for (let j: uint32 = 0; j < failed.count(); j += 1) all.append(failed.at(j));
            this.facts.boundaries.append(this.facts.pool.run(all));
        }
    }

    private live(this: mut<Publication>, survivors: Survivors, rights: mut<UseEvidence>, id: OperationId): Run<LivePlace> {
        let rows = new IdList<LivePlace>();
        const op = this.records.body.row(id).operation;
        for (let at = survivors.first(id.position); at !== 0; at = survivors.after(at)) {
            const slot = survivors.slot(at);
            if (is<Await>(op) && is<Id<Slot>>(op.task) && op.task.same(slot)) continue;
            if (is<Advance>(op) && op.source.same(slot)) continue;
            if (is<Yield>(op) && is<Id<Slot>>(op.value) && op.value.same(slot)) continue;
            const subject = this.records.subjects.slot(slot);
            const place = this.place(subject);
            const owner = !this.records.subjects.duty(subject).same(dutyNothing);
            const evidence = rights.forLive(this.records, this.facts, this.places, id, slot);
            const detail = new LivePath(evidence.support, new Run<Slot>(0, 0), evidence.until, false);
            rows.append(this.facts.live.add(new LivePlace(place, owner, null, detail)));
        }
        return this.facts.pool.run(rows);
    }

    private frame(this: mut<Publication>, t: Transfer, pause: Paused): void {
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
            if (waiting === null ? pending !== null : pending === null || !waiting.same(pending)) continue;
            const site = start.site;
            if (!is<Edge>(site)) continue;
            if (site.way.same(wayClosed)) close = at;
            else if (site.way.same(wayCompleted)) {
                deliveries.append(this.facts.deliveries.add(new FrameDelivery(request ? frameRequest : frameValue, at)));
            } else if (site.way.same(wayFailed)) deliveries.append(this.facts.deliveries.add(new FrameDelivery(frameError, at)));
            else if (site.way.same(wayEnded)) deliveries.append(this.facts.deliveries.add(new FrameDelivery(frameExhausted, at)));
        }
        if (close === null) throw new Error("No close at suspension");
        const outstanding = is<Await>(op) && is<Id<Slot>>(op.task) ? op.task : is<Advance>(op) ? op.source : null;
        const ready = is<Yield>(op) && is<Id<Slot>>(op.value) ? op.value : null;
        const details = new FrameDetails(outstanding, ready, this.facts.pool.run(deliveries), close);
        const live = this.facts.operations.at(id).live;
        const frame = this.facts.frames.add(new Frame(id, live, waiting, details));
        if (!frame.same(pause.frame)) throw new Error("Suspension out of order");
    }

    private uses(this: mut<Publication>, rights: mut<UseEvidence>, site: OperationId | ActionId, rows: List<OperandUse>): Run<Use> {
        let uses = new IdList<Use>();
        for (let j: uint32 = 0; j < rowCount(rows); j += 1) {
            const row: OperandUse = rowAt(rows, j);
            const evidence: UseRights = is<Id<OperationRow>>(site)
                ? rights.forOperation(this.records, this.facts, this.places, site, j)
                : rights.forAction(this.records, this.facts, this.places, this.points.at(site.position), row);
            const details = new UseDetails(row.recipient, row.access, evidence.support, evidence.until);
            uses.append(this.facts.uses.add(new Use(site, j, row.action, row.subject, details)));
        }
        return this.facts.pool.run(uses);
    }

    private actions(this: mut<Publication>, rights: mut<UseEvidence>): void {
        for (let i: uint32 = 0; i < this.facts.actions.count(); i += 1) {
            const action = new Id<Action>(i);
            const work = this.facts.actions.at(action).work;
            const place = is<RunEnd>(work) ? this.facts.releases.at(work.step).place : null;
            const rows = place !== null && place.position >= this.records.body.placeCount()
                ? endUses(place) : orderedActionUses(this.records.body, this.facts, action);
            const uses = this.uses(rights, action, rows);
            this.facts.actionUses.append(uses);
        }
    }

    run(this: mut<Publication>, survivors: Survivors, rights: mut<UseEvidence>): void {
        this.routes();
        for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
            const t = this.graph.at(i);
            if (t.start !== null) rights.start(t.point, t.start);
        }
        for (let i: uint32 = 0; i < this.records.body.operationCount(); i += 1) {
            const id = new Id<OperationRow>(i);
            const starts = this.facts.pool.run(this.graph.operations.at(i));
            const waiting = this.facts.pool.run(this.graph.continuations.at(i));
            const live = this.live(survivors, rights, id);
            const rows = orderedUses(this.records.body, id);
            const uses = this.uses(rights, id, rows);
            this.facts.operations.append(new OperationFacts(rowAt(this.outcomes, i), starts, live, waiting, uses));
            this.facts.conversion.append(null);
        }
        this.actions(rights);
        for (let i: uint32 = 0; i < this.graph.count(); i += 1) {
            const t = this.graph.at(i);
            const pause = t.to;
            if (is<Paused>(pause)) this.frame(t, pause);
        }
    }

    finish(this: owned<Publication>): List<NewPlace> {
        const empty = createList<NewPlace>();
        const result = move(this.places);
        this.places = move(empty);
        return move(result);
    }
}
