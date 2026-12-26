import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Advance, Leave, ReturnExit } from "../../core/operations/control.js";
import { Edge, wayClosed, wayCompleted, wayEnded, wayFailed, wayLeft, wayReleased } from "../../core/bodies/edge.js";
import { FieldStep, type Place, type PlaceId } from "../../core/storage/place.js";
import { always, ByFlag, Continuation, Either, Flag, FlagChange, type FlagId, LivePlace, Release, ReleaseList, type ReleaseListId, type ReleaseStep,
    ScopeExit } from "../../core/bodies/release.js";
import { Run } from "../../core/storage/run.js";
import { CaptureSlot, InputSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import { type Facts, OperationFacts, Outcome } from "../../core/bodies/verified.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { dutyNothing, dutyPlain } from "../state/evidence.js";
import { Departure, Drain, Fill, Pause, Replacement } from "../places/journal.js";
import { type ForkStep, type ListId, type ListRow, type ListStep, OwnerStep, PartStep } from "../places/lists.js";
import { entered, nowhere } from "../effects/outcome.js";
import type { Survivors } from "./suspension.js";
import type { Records } from "../places/records.js";
import { unsure, unfinished } from "../state/state.js";
import { ArrivalSubject, FieldSubject, type Subject, type SubjectId } from "../state/subjects.js";

// A place that a release names. The body gets it after the analysis, with the next free id.
export class NewPlace {
    readonly slot: SlotId;
    readonly steps: List<FieldStep>;
    readonly type: TypeId;

    constructor(slot: SlotId, steps: owned<List<FieldStep>>, type: TypeId) {
        this.slot = slot;
        this.steps = move(steps);
        this.type = type;
    }
}

// Entries of the journal that belong together. Each number is one more than a position, and zero ends a chain.
class Chains {
    first: Uint32Vector;
    next: Uint32Vector;

    constructor(owners: uint32, entries: uint32) {
        this.first = zeros(owners);
        this.next = zeros(entries);
    }

    // From the last entry to the first one, so a chain has the order of the journal.
    put(this: mut<Chains>, owner: uint32, entry: uint32): void {
        const first = this.first.at(owner);
        this.next.replace(entry, first);
        this.first.replace(owner, entry + 1);
    }
}

// Several releases on one way out can fail, and they all go on in the same way.
function first(known: mut<PairIndex>, place: uint32, edge: Edge): boolean {
    return known.insert(place, edge.operation.position, 0) === null;
}

// An operation with no replacement, crossing or pending finalizer has one of five answers.
const noLive = new Run<LivePlace>(0, 0);
const noWaiting = new Run<Continuation>(0, 0);
const absent = new OperationFacts(nowhere, null, noLive, noWaiting);
const stopped = new OperationFacts(entered, null, noLive, noWaiting);
const returned = new OperationFacts(new Outcome(true, false, true, false), null, noLive, noWaiting);
const failed = new OperationFacts(new Outcome(true, true, false, false), null, noLive, noWaiting);
const eitherWay = new OperationFacts(new Outcome(true, true, true, false), null, noLive, noWaiting);

function plain(outcome: Outcome): OperationFacts {
    if (!outcome.reached) return absent;
    if (outcome.fails) return outcome.completes ? eitherWay : failed;
    return outcome.completes ? returned : stopped;
}

// Makes the facts of an accepted body from the journal.
class Publisher {
    private readonly records: borrow<Records, records>;
    private readonly outcomes: borrow<List<Outcome>, outcomes>;
    private facts: mut<Facts, facts>;
    places: List<NewPlace>;
    // Fills and drains by subject, exits by scope, waiting edges by protected region.
    private holders: Chains;
    private exits: Chains;
    private pauses: Chains;
    // One more than the id for each subject, step and list that has been asked for.
    private placed: Uint32Vector;
    private flagged: Uint32Vector;
    private stepped: Uint32Vector;
    private listed: Uint32Vector;
    // The scopes that each `break` or `continue` goes out of, and the scopes and regions with an exit for a release that fails.
    private jumps: PairIndex;
    private spilled: PairIndex;
    private waited: PairIndex;

    constructor(records: Records, outcomes: List<Outcome>, facts: mut<Facts>) {
        const entries = records.journal.count();
        this.records = records;
        this.outcomes = outcomes;
        this.facts = facts;
        this.places = createList<NewPlace>();
        this.holders = new Chains(records.subjects.count(), entries);
        this.exits = new Chains(records.body.rows.scopes.count(), entries);
        this.pauses = new Chains(records.body.rows.operations.count(), entries);
        this.placed = zeros(records.subjects.count());
        this.flagged = zeros(records.subjects.count());
        this.stepped = zeros(records.lists.steps());
        this.listed = zeros(records.lists.count());
        this.jumps = new PairIndex();
        this.spilled = new PairIndex();
        this.waited = new PairIndex();
        for (let entry = entries; entry > 0; entry -= 1) {
            const row = records.journal.at(entry - 1);
            if (is<Departure>(row)) {
                this.exits.put(row.scope.position, entry - 1);
                const operation = records.body.rows.operations.at(row.edge.operation).operation;
                const jumps = is<Leave>(operation) && !is<ReturnExit>(operation.exit) && row.edge.way.same(wayLeft);
                if (jumps) this.jumps.insert(row.scope.position, row.edge.operation.position, 0);
            }
            else if (is<Pause>(row)) this.pauses.put(row.protect.position, entry - 1);
            else if (is<Fill>(row)) this.holders.put(row.subject.position, entry - 1);
            else if (is<Drain>(row)) this.holders.put(row.subject.position, entry - 1);
        }
    }

    private place(this: mut<Publisher>, subject: SubjectId): PlaceId {
        const known = this.placed.at(subject.position);
        if (known !== 0) return new Id<Place>(known - 1);
        const id = this.records.body.rows.places.count() + rowCount(this.places);
        const steps = path(this.records, subject);
        const slot = this.records.subjects.root(subject);
        appendRow(this.places, new NewPlace(slot, move(steps), this.records.subjects.type(subject)));
        this.placed.replace(subject.position, id + 1);
        return new Id<Place>(id);
    }

    private change(this: mut<Publisher>, list: mut<IdList<FlagChange>>, edge: Edge, unless: FlagId | null): void {
        list.append(this.facts.changes.add(new FlagChange(edge, unless)));
    }

    // Every operation that filled the subject ended normally. `first` is true if only the first store counts.
    private fills(this: mut<Publisher>, list: mut<IdList<FlagChange>>, subject: SubjectId, first: boolean): void {
        for (let entry = this.holders.first.at(subject.position); entry !== 0; entry = this.holders.next.at(entry - 1)) {
            const row = this.records.journal.at(entry - 1);
            if (!is<Fill>(row)) continue;
            const unless = first && unsure(row.before) ? this.flag(subject) : null;
            this.change(list, new Edge(row.operation, wayCompleted), unless);
        }
    }

    // A new object has all of its fields. If it was built here, each field has been filled by itself.
    private around(this: mut<Publisher>, list: mut<IdList<FlagChange>>, object: SubjectId): void {
        for (let entry = this.holders.first.at(object.position); entry !== 0; entry = this.holders.next.at(entry - 1)) {
            const row = this.records.journal.at(entry - 1);
            if (is<Fill>(row) && !row.before.same(unfinished())) this.change(list, new Edge(row.operation, wayCompleted), null);
        }
    }

    private drains(this: mut<Publisher>, list: mut<IdList<FlagChange>>, subject: SubjectId): void {
        for (let entry = this.holders.first.at(subject.position); entry !== 0; entry = this.holders.next.at(entry - 1)) {
            const row = this.records.journal.at(entry - 1);
            if (!is<Drain>(row)) continue;
            const id = row.operation;
            // Nobody reads a flag after control has left.
            if (is<Leave>(this.records.body.rows.operations.at(id).operation)) continue;
            const outcome: Outcome = rowAt(this.outcomes, id.position);
            // With an item the sequence is there again.
            const steps = is<Advance>(this.records.body.rows.operations.at(id).operation);
            if (steps) this.change(list, new Edge(id, wayEnded), null);
            else if (outcome.completes) this.change(list, new Edge(id, wayCompleted), null);
            if (outcome.fails) this.change(list, new Edge(id, wayFailed), null);
            if (outcome.closes) this.change(list, new Edge(id, wayClosed), null);
        }
    }

    private flag(this: mut<Publisher>, subject: SubjectId): FlagId {
        const known = this.flagged.at(subject.position);
        if (known !== 0) return new Id<Flag>(known - 1);
        let set = new IdList<FlagChange>();
        let clear = new IdList<FlagChange>();
        const row: Subject = this.records.subjects.at(subject);
        const slot: Slot = this.records.body.rows.slots.at(this.records.subjects.root(subject));
        let start = is<InputSlot | CaptureSlot>(slot.role);
        if (is<ArrivalSubject>(row)) {
            this.fills(set, row.second, true);
            this.fills(clear, row.first, true);
            start = false;
        } else {
            this.fills(set, subject, false);
            let at: Subject = row;
            while (is<FieldSubject>(at)) {
                this.around(set, at.object);
                at = this.records.subjects.at(at.object);
            }
            this.drains(clear, subject);
        }
        const sets = this.facts.pool.run(set);
        const clears = this.facts.pool.run(clear);
        const id = this.facts.flags.add(new Flag(slot.scope, start, sets, clears));
        this.flagged.replace(subject.position, id.position + 1);
        return id;
    }

    private step(this: mut<Publisher>, id: Id<ListStep>): Id<ReleaseStep> {
        const known = this.stepped.at(id.position);
        if (known !== 0) return new Id<ReleaseStep>(known - 1);
        const row: ListStep = this.records.lists.step(id);
        const made = is<OwnerStep>(row) ? this.owner(row) : is<PartStep>(row) ? this.part(row) : this.either(row);
        const step = this.facts.releases.add(made);
        this.stepped.replace(id.position, step.position + 1);
        return step;
    }

    private owner(this: mut<Publisher>, row: OwnerStep): ReleaseStep {
        const place = this.place(row.subject);
        const type = this.records.subjects.type(row.subject);
        const plain = this.records.subjects.lenient(row.subject).same(dutyPlain);
        if (!row.flagged) return new Release(place, type, always, plain);
        return new Release(place, type, new ByFlag(this.flag(row.subject)), plain);
    }

    private part(row: PartStep): ReleaseStep {
        const type = this.records.body.rows.places.at(row.place).type;
        return new Release(row.place, type, always, row.plain);
    }

    private either(this: mut<Publisher>, row: ForkStep): ReleaseStep {
        const flag = this.flag(row.flag);
        const first = this.releases(row.first);
        const second = this.releases(row.second);
        return new Either(flag, first, second);
    }

    // The steps get their ids in the order of the list, and the lists from the last one that is new.
    private releases(this: mut<Publisher>, list: ListId): ReleaseListId | null {
        let fresh = new IdList<ListRow>();
        let steps = new IdList<ReleaseStep>();
        let at = list;
        while (this.listed.at(at.position) === 0) {
            const row: ListRow = this.records.lists.at(at);
            if (row.step === null || row.rest === null) break;
            fresh.append(at);
            steps.append(this.step(row.step));
            at = row.rest;
        }
        const known = this.listed.at(at.position);
        let result: ReleaseListId | null = known === 0 ? null : new Id<ReleaseList>(known - 1);
        while (fresh.count() !== 0) {
            const id = this.facts.lists.add(new ReleaseList(steps.pop(), result));
            this.listed.replace(fresh.pop().position, id.position + 1);
            result = id;
        }
        return result;
    }

    private continuations(this: mut<Publisher>, protect: uint32): Run<Continuation> {
        let rows = new IdList<Continuation>();
        for (let entry = this.pauses.first.at(protect); entry !== 0; entry = this.pauses.next.at(entry - 1)) {
            const row = this.records.journal.at(entry - 1);
            if (!is<Pause>(row) || (row.edge.way.same(wayReleased) && !first(this.waited, protect, row.edge))) continue;
            rows.append(this.facts.continuations.add(new Continuation(row.edge, row.slot)));
        }
        return this.facts.pool.run(rows);
    }

    // What lives across each suspension.
    private survivors(this: mut<Publisher>, survivors: Survivors, operation: uint32): Run<LivePlace> {
        let rows = new IdList<LivePlace>();
        for (let entry = survivors.first(operation); entry !== 0; entry = survivors.after(entry)) {
            const subject = this.records.subjects.slot(survivors.slot(entry));
            const place = this.place(subject);
            rows.append(this.facts.live.add(new LivePlace(place, !this.records.subjects.duty(subject).same(dutyNothing))));
        }
        return this.facts.pool.run(rows);
    }

    operations(this: mut<Publisher>, survivors: Survivors, spares: Uint32Vector): void {
        const count = this.records.body.rows.operations.count();
        let previous = zeros(count);
        for (let entry: uint32 = 0; entry < this.records.journal.count(); entry += 1) {
            const row = this.records.journal.at(entry);
            if (is<Replacement>(row)) {
                this.releases(row.releases);
                previous.replace(row.operation.position, this.listed.at(row.releases.position));
            }
        }
        for (let row: uint32 = 0; row < count; row += 1) {
            const outcome: Outcome = rowAt(this.outcomes, row);
            const old = previous.at(row);
            const waiting = this.pauses.first.at(row) === 0 ? noWaiting : this.continuations(row);
            const live = survivors.first(row) === 0 ? noLive : this.survivors(survivors, row);
            if (old === 0 && waiting.count === 0 && live.count === 0) this.facts.operations.append(plain(outcome));
            else this.facts.operations.append(new OperationFacts(outcome,
                old === 0 ? null : new Id<ReleaseList>(old - 1), live, waiting));
            this.facts.spare.append(spares.at(row) !== 0);
        }
    }

    // The exits of each scope, in the order in which control left by them.
    scopes(this: mut<Publisher>): void {
        for (let scope: uint32 = 0; scope < this.records.body.rows.scopes.count(); scope += 1) {
            let exits = new IdList<ScopeExit>();
            for (let entry = this.exits.first.at(scope); entry !== 0; entry = this.exits.next.at(entry - 1)) {
                const row = this.records.journal.at(entry - 1);
                if (!is<Departure>(row)) throw new Error("An exit is not a departure");
                // Where the edge itself has gone, its own list goes on.
                const known = !row.edge.way.same(wayReleased) || this.jumps.lookup(scope, row.edge.operation.position) === null;
                if (!known || (row.edge.way.same(wayReleased) && !first(this.spilled, scope, row.edge))) continue;
                const releases = this.releases(row.releases);
                exits.append(this.facts.exits.add(new ScopeExit(row.scope, row.edge, releases)));
            }
            const run = this.facts.pool.run(exits);
            this.facts.scopes.append(run);
        }
    }
}

// The fields from the slot to the subject.
function path(records: Records, subject: SubjectId): List<FieldStep> {
    let fields = new IdList<Subject>();
    let at: Subject = records.subjects.at(subject);
    let id = subject;
    while (is<FieldSubject>(at)) {
        fields.append(id);
        id = at.object;
        at = records.subjects.at(id);
    }
    let result = createList<FieldStep>();
    for (let position = fields.count(); position > 0; position -= 1) {
        const field = records.subjects.at(fields.at(position - 1));
        if (is<FieldSubject>(field)) appendRow(result, new FieldStep(field.position, field.type));
    }
    return move(result);
}

// Fills the facts, and gives the places that the body still needs.
export function publish(records: Records, outcomes: List<Outcome>, survivors: Survivors, spares: Uint32Vector, facts: mut<Facts>): List<NewPlace> {
    let publisher = new Publisher(records, outcomes, facts);
    publisher.operations(survivors, spares);
    publisher.scopes();
    const none = createList<NewPlace>();
    const places = move(publisher.places);
    publisher.places = move(none);
    return move(places);
}
