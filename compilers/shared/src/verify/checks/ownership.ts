import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { ArrayBuild, Begin, ClosureBuild, Complete } from "../../core/operations/build.js";
import { Call, elementUse } from "../../core/operations/call.js";
import { Background, Await, Leave, Advance, Produce, Yield } from "../../core/operations/control.js";
import { type Edge, wayClosed, wayCompleted, wayLeft } from "../../core/bodies/edge.js";
import type { Fillers } from "../../core/bodies/fillers.js";
import { type OperationInputs, resultOf, returnedTo, partSlots } from "../../core/bodies/inputs.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import type { Place, PlaceId, Taken } from "../../core/storage/place.js";
import type { Run, BodyPool } from "../../core/storage/run.js";
import { isResult, isTemporary, type Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Move, Write } from "../../core/operations/transfer.js";
import { issueFIELD01, issueFIELD03, issueFIELD05, issueLOCAL01, issueMOVE02 } from "../../diagnostics/codes.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Merge } from "../../flow/paths.js";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Conditions, Found } from "../places/conditions.js";
import type { Course } from "../effects/course.js";
import { readPlace } from "../effects/outcome.js";
import { dutyNothing } from "../state/evidence.js";
import type { Fallible } from "../obligations/fallible.js";
import { hole, setState, settle, stateOf, mergedHolding } from "../obligations/holdings.js";
import { Known, rouse } from "../obligations/known.js";
import {
    type Entry,
    Departure,
    Drain,
    Fill,
    FinalizerEntry,
    Misuse,
    Pause,
    ReceiverInstall,
    Replacement,
} from "../places/journal.js";
import { Escapes } from "../effects/escapes.js";
import { type ListId, noReleases } from "../places/lists.js";
import type { Recording } from "../state/recording.js";
import { type Holdings, Records } from "../places/records.js";
import { abandoning, contribution, replaced, replacedPart, Request } from "../releases/release.js";
import { givenBy } from "../state/returns.js";
import type { Rule } from "../effects/rule.js";
import { Standing } from "../releases/standing.js";
import {
    empty,
    full,
    incomplete,
    lesser,
    maybe,
    present,
    type State,
    unfinished,
    vacated,
    whole,
} from "../state/state.js";
import { FieldSubject, type Subject, type SubjectId, type Target } from "../state/subjects.js";
import { delivered, enclosed, keepCaptures, listed, stored } from "../obligations/unfinished.js";
import type { Departing } from "../effects/waiting.js";

import { acquire, readableOwner, vacate } from "./replacements.js";

// What each slot and each field holds.
export class Ownership implements Rule<Subject, State>, Merge<Subject, State> {
    private readonly body: borrow<Body, course>;
    records: origins<Records, course>;
    fallible: mut<Fallible, fallible>;
    escapes: origins<Escapes, course>;
    // Whether the last releases can fail.
    private spilling: boolean;
    private standing: Standing;
    readonly conditions: borrow<Conditions, conditions>;
    private readonly fillers: borrow<Fillers, fillers>;
    // The places that somebody else can write from the current operation on.
    private begun: IdList<Place>;
    private readonly inputs: borrow<OperationInputs, course>;
    private readonly openWays: boolean;
    // About the value that the current operation takes over.
    private known: Known;
    // The value of a slot that the current operation reads can be missing.
    private lacking: boolean;
    // The place that it names is wrong. It has been reported, except if the slot has no name.
    private refused: boolean;
    // The release of a result that nobody gets any more. It belongs to the scope that is left next.
    private abandoned: ListId;
    // The last operation that stored a result, and one more than that for each `Leave` with a return.
    private stored: OperationId | null;
    private writers: Uint32Vector;

    constructor(
        course: Course,
        fallible: mut<Fallible>,
        conditions: Conditions,
        fillers: Fillers,
        request: Span | null,
    ) {
        const body: borrow<Body> = course.body;
        this.body = body;
        this.records = new Records(body, course.evidence, course.judges(), request);
        this.fallible = fallible;
        this.standing = new Standing(body, this.records.scopes);
        this.conditions = conditions;
        this.fillers = fillers;
        this.begun = new IdList<Place>();
        this.escapes = new Escapes(course);
        this.spilling = false;
        this.inputs = course.inputs;
        this.openWays = course.opens() || course.body.rows.joined !== null;
        this.known = new Known();
        this.lacking = false;
        this.refused = false;
        this.abandoned = noReleases();
        this.stored = null;
        this.writers = zeros(body.rows.operations.count());
    }

    begin(this: mut<Ownership>, held: mut<Holdings>): void {
        this.receive(held, this.body.inputs);
        this.receive(held, this.body.captures);
    }

    private receive(held: mut<Holdings>, slots: Run<Slot, BodyPool>): void {
        for (let position: uint32 = 0; position < slots.count; position += 1) {
            const slot = this.body.rows.pool.at(slots, position);
            held.set(this.records.subjects.slot(slot), full());
        }
    }

    private readable(held: Holdings, slot: SlotId): boolean {
        const state = stateOf(this.records.subjects, held, this.records.subjects.slot(slot));
        return readableOwner(state);
    }

    private refuse(this: mut<Ownership>, code: DiagnosticCode, site: Span, subject: SubjectId): void {
        this.refused = true;
        this.records.misuse(code, site, subject);
    }

    // One unit was charged for the operation. This is for the parts of the subjects that it touches.
    private charge(work: uint32, operation: OperationId, reports: mut<Reports>): boolean {
        return work === 0 || reports.spend(work) || reports.admitWork(chargeFlow, work, this.records.span(operation));
    }

    skips(operation: OperationId): boolean {
        return false;
    }

    take(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        const inputCount = this.inputs.of(operation).count();
        this.lacking = false;
        this.refused = false;
        this.spilling = false;
        let work: uint32 = 0;
        for (let position: uint32 = 0; position < inputCount; position += 1) {
            const slot = this.inputs.of(operation).at(position).slot;
            if (this.inputs.of(operation).at(position).taken) {
                work += this.records.subjects.parts(this.records.subjects.slot(slot));
            }
            if (!this.readable(held, slot)) {
                this.miss(slot, operation);
            }
        }
        const read = readPlace(row);
        work += this.touched(row, read);
        if (!this.charge(work, operation, reports)) {
            return false;
        }
        this.known.read(this.records, held, row);
        if (read !== null) {
            this.examine(held, read, operation, false);
        } else if (is<Write>(row)) {
            this.replace(held, row, operation);
        } else if (is<Complete>(row)) {
            this.complete(held, row.object, operation);
        } else if (is<Leave>(row)) {
            const stored = this.stored;
            if (stored !== null) {
                this.writers.replace(operation.position, stored.position + 1);
            }
        }
        // A non-task substitution removes Background. Its result then ends in this expression's scope.
        if (
            !this.openWays ||
            !is<Background>(row) ||
            !row.mixed ||
            this.records.evidence.delayed(this.body.rows.slots.at(row.value).type)
        ) {
            this.drain(held, operation);
        }
        if (is<Move>(row)) {
            this.moveOut(held, row, operation);
        }
        this.fillers.begins(row, this.inputs.of(operation), this.begun);
        for (let position: uint32 = 0; position < this.begun.count(); position += 1) {
            rouse(this.records, held, this.begun.at(position));
        }
        if (is<Call>(row)) {
            stored(this.records, this.body, row, operation);
            this.shorten(row, operation);
        } else if (is<ArrayBuild>(row)) {
            listed(this.records, row.type, operation);
        } else if (is<ClosureBuild>(row)) {
            enclosed(this.records, this.body, row);
        } else if (is<Background>(row)) {
            delivered(this.records, this.body, row.value, operation);
        }
        const outstanding: Taken | null = is<Await>(row)
            ? row.task
            : is<Yield | Advance>(row)
              ? this.deliver(row, operation)
              : null;
        if (is<Id<Slot>>(outstanding) && this.fallible.slot(outstanding)) {
            const reason = this.fallible.reasons.type(this.body.rows.slots.at(outstanding).type);
            this.fallible.note(null, operation, this.records.recording.point, reason);
        }
        return true;
    }

    // An item of an asynchronous sequence can be left behind before somebody has taken it.
    private deliver(this: mut<Ownership>, row: Yield | Advance, operation: OperationId): Taken | null {
        if (is<Advance>(row)) {
            const item = row.item;
            if (!is<Produce>(item) || !item.waits) {
                return null;
            }
            delivered(this.records, this.body, item.value, operation);
            return row.source;
        }
        if (!this.records.evidence.form().waits) {
            return null;
        }
        if (is<Id<Slot>>(row.value)) {
            delivered(this.records, this.body, row.value, operation);
        }
        return row.value;
    }

    // The parts of the place that the operation reads or replaces, or of the object that it completes.
    private touched(this: mut<Ownership>, row: Operation, read: PlaceId | null): uint32 {
        if (is<Complete>(row)) {
            return this.records.subjects.fieldCount(this.records.subjects.slot(row.object));
        }
        const place = is<Write>(row) ? row.place : read;
        const target = place === null ? null : this.records.subjects.target(place);
        return target === null ? 0 : this.records.subjects.parts(target.subject);
    }

    private miss(this: mut<Ownership>, slot: SlotId, operation: OperationId): void {
        this.lacking = true;
        const subject = this.records.subjects.slot(slot);
        if (this.body.rows.slots.at(slot).name !== null) {
            const site = this.records.evidence.root(this.body.rows.operations.at(operation).origin);
            this.refuse(issueLOCAL01, site, subject);
        }
    }

    // The slots that the operation takes over are empty afterwards.
    private drain(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId): void {
        const inputCount = this.inputs.of(operation).count();
        for (let position: uint32 = 0; position < inputCount; position += 1) {
            const input = this.inputs.of(operation).at(position);
            const subject = this.records.subjects.slot(input.slot);
            if (input.taken) {
                this.clear(held, subject, operation);
            }
        }
    }

    private clear(this: mut<Ownership>, held: mut<Holdings>, subject: SubjectId, operation: OperationId): void {
        vacate(this.records.subjects, held, subject);
        // A staging slot ends at handoff. A moved binding can be refilled
        // in the same lifetime, even on a later visit to this statement.
        const slot = this.body.slot(this.records.subjects.root(subject));
        setState(this.records.subjects, held, subject, isTemporary(slot) ? empty() : vacated());
        settle(this.records.subjects, held, subject);
        if (this.recorded(subject)) {
            this.records.note(new Drain(subject, operation));
        }
    }

    private moveOut(this: mut<Ownership>, held: mut<Holdings>, row: Move, operation: OperationId): void {
        const target = this.records.subjects.target(row.place);
        if (target === null) {
            throw new Error("A constant is moved");
        }
        if (!target.whole && !this.records.subjects.payload(row.place)) {
            throw new Error("A value is moved out of a place that does not own it");
        }
        const subject = target.subject;
        // A move that is refused leaves everything as it was. The value can be put in order afterwards.
        if (!this.lacking && !this.refused) {
            this.clear(held, subject, operation);
        }
    }

    // Everything on the way to the place has to be there, and for a read also the place and its parts.
    private examine(
        this: mut<Ownership>,
        held: Holdings,
        place: PlaceId,
        operation: OperationId,
        written: boolean,
    ): Target | null {
        const target = this.records.subjects.target(place);
        if (target === null) {
            return null;
        }
        const root = this.records.subjects.root(target.subject);
        const start = this.records.subjects.slot(root);
        const stored = written && target.whole;
        if (!this.readable(held, root) || (stored && start.same(target.subject))) {
            return target;
        }
        const early = incomplete(stateOf(this.records.subjects, held, start));
        if (early && start.same(target.subject)) {
            if (!target.whole) {
                return target;
            }
            const method = this.records.evidence.method(this.body.rows.operations.at(operation).origin);
            if (method !== null && this.lends(held, start, operation)) {
                return target;
            }
            this.refused = true;
            const site = this.records.span(operation);
            this.records.blame(Misuse.plain(issueFIELD03, site, method));
            return target;
        }
        const missing = this.missing(held, target.subject, stored);
        if (missing === null) {
            return target;
        }
        const direct = this.records.subjects.object(missing).same(start);
        const origin = this.body.rows.operations.at(operation).origin;
        const site = early && direct ? this.records.evidence.member(origin, 0) : this.records.evidence.place(origin);
        this.refuse(early && direct ? issueFIELD05 : issueMOVE02, site, missing);
        return target;
    }

    // Whether the operation is a loan of an object with all its fields.
    private lends(held: Holdings, object: SubjectId, operation: OperationId): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        return is<Borrow>(row) && hole(this.records.subjects, held, object) === null;
    }

    // The outermost field on the way that can be missing, or else the first missing part inside. A field that is
    // written may be missing itself.
    private missing(held: Holdings, subject: SubjectId, stored: boolean): SubjectId | null {
        let found: SubjectId | null = null;
        let at = subject;
        while (is<FieldSubject>(this.records.subjects.at(at))) {
            const wanted = !stored || !at.same(subject);
            if (wanted && !whole(stateOf(this.records.subjects, held, at))) {
                found = at;
            }
            at = this.records.subjects.object(at);
        }
        return found !== null || stored ? found : hole(this.records.subjects, held, subject);
    }

    // The old value ends before the new one is stored.
    private replace(this: mut<Ownership>, held: Holdings, row: Write, operation: OperationId): void {
        const target = this.examine(held, row.place, operation, true);
        if (target === null) {
            return;
        }
        if (this.lacking || this.refused) {
            this.presume(row, operation);
            return;
        }
        if (!target.whole) {
            const releases = replacedPart(this.records, row, operation);
            this.supersede(new Replacement(operation, releases, full(), null));
            return;
        }
        const before = stateOf(this.records.subjects, held, target.subject);
        const missing = present(before) ? hole(this.records.subjects, held, target.subject) : null;
        if (missing !== null) {
            const site = this.records.evidence.place(this.body.rows.operations.at(operation).origin);
            this.refuse(issueMOVE02, site, missing);
            this.presume(row, operation);
            return;
        }
        const releases = replaced(this.records, held, target.subject, operation);
        this.supersede(new Replacement(operation, releases, before, target.subject));
    }

    // An instance may avoid a refused store in the covering walk. In
    // verification it has no replacement edge for the loan walk to follow.
    private presume(this: mut<Ownership>, row: Write, operation: OperationId): void {
        if (this.records.judges) {
            return;
        }
        const type = this.body.rows.places.at(row.place).type;
        if (!this.fallible.part(row.place)) {
            return;
        }
        const reason = this.fallible.reasons.type(type);
        this.spillAt(operation, reason);
    }

    private supersede(this: mut<Ownership>, entry: Replacement): void {
        const recorded: Entry = entry;
        this.records.note(recorded);
        if (entry.releases.same(noReleases())) {
            return;
        }
        const reason = this.fallible.list(this.records, entry.releases);
        if (reason !== 0) {
            this.spillAt(entry.operation, reason);
        }
    }

    // Elements of a list are released when the operation is complete otherwise.
    private shorten(this: mut<Ownership>, row: Call, operation: OperationId): void {
        const target = elementUse(row.target);
        if (target === null || !target.use.releases) {
            return;
        }
        const type = this.records.evidence.element(target.type);
        if (type === null || !this.fallible.range(operation, type)) {
            return;
        }
        const reason = this.fallible.reasons.type(type);
        this.spillAt(operation, reason);
    }

    private spillAt(this: mut<Ownership>, operation: OperationId, reason: uint32): void {
        this.fallible.note(null, operation, this.records.recording.point, reason);
        this.records.spilled = this.records.span(operation);
        this.spilling = true;
    }

    // Every field of a new object has to be there at the end of its construction.
    private complete(this: mut<Ownership>, held: Holdings, slot: SlotId, operation: OperationId): void {
        const object = this.records.subjects.slot(slot);
        const count = this.records.subjects.fieldCount(object);
        const site = this.records.span(operation);
        for (let position: uint32 = 0; position < count; position += 1) {
            const field = this.records.subjects.field(object, position);
            if (!whole(stateOf(this.records.subjects, held, field))) {
                this.records.misuse(issueFIELD01, site, field);
            }
        }
    }

    give(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId, reports: mut<Reports>): boolean {
        const instruction: borrow<OperationRow> = this.body.rows.operations.at(operation);
        const row = instruction.operation;
        const result = resultOf(instruction.operation);
        if (is<Begin>(row)) {
            return this.start(held, row, operation, reports);
        }
        if (is<Complete>(row)) {
            const object = this.records.subjects.slot(row.object);
            return this.fill(held, object, operation, reports);
        }
        if (result !== null) {
            const subject = this.records.subjects.slot(result);
            if (this.owned(held, subject)) {
                throw new Error("A temporary owner is filled twice");
            }
            const back = returnedTo(instruction.operation);
            const again = back === null ? null : this.records.subjects.slot(back);
            if (again !== null && !this.fill(held, again, operation, reports)) {
                return false;
            }
            return this.fill(held, subject, operation, reports);
        }
        if (is<Parts>(row)) {
            return this.divide(held, row, operation, reports);
        }
        if (!is<Write>(row)) {
            return true;
        }
        const target = this.records.subjects.target(row.place);
        if (target === null || !target.whole) {
            return true;
        }
        const root = this.records.subjects.root(target.subject);
        const all = this.records.subjects.slot(root).same(target.subject);
        if (all && isResult(this.body.rows.slots.at(root))) {
            this.stored = operation;
        }
        const receiver = this.records.receiverAt(row.place);
        if (receiver === null) {
            return this.fill(held, target.subject, operation, reports);
        }
        if (!this.charge(this.records.subjects.parts(receiver), operation, reports)) {
            return false;
        }
        // Only the destination can change from missing to full at this install.
        const before = stateOf(this.records.subjects, held, target.subject);
        if (!this.fill(held, target.subject, operation, reports)) {
            return false;
        }
        const ready = hole(this.records.subjects, held, receiver) === null;
        this.records.note(new ReceiverInstall(before, ready));
        return true;
    }

    private divide(
        this: mut<Ownership>,
        held: mut<Holdings>,
        row: Parts,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        const slots = partSlots(this.body.rows, row);
        for (let position: uint32 = 0; position < slots.count(); position += 1) {
            const subject = this.records.subjects.slot(slots.at(position));
            if (this.owned(held, subject)) {
                throw new Error("A temporary owner is filled twice");
            }
            if (!this.fill(held, subject, operation, reports)) {
                return false;
            }
        }
        return true;
    }

    private owned(held: Holdings, subject: SubjectId): boolean {
        return (
            !this.records.subjects.duty(subject).same(dutyNothing) &&
            present(stateOf(this.records.subjects, held, subject))
        );
    }

    // An object without any of its fields.
    private start(
        this: mut<Ownership>,
        held: mut<Holdings>,
        row: Begin,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        const object = this.records.subjects.slot(row.result);
        if (this.owned(held, object)) {
            throw new Error("An object is begun twice");
        }
        const count = this.records.subjects.fieldCount(object);
        const site = this.records.span(operation);
        if (!reports.admitWork(chargeFlow, count, site)) {
            return false;
        }
        settle(this.records.subjects, held, object);
        held.set(object, unfinished());
        for (let position: uint32 = 0; position < count; position += 1) {
            held.set(this.records.subjects.field(object, position), empty());
        }
        return true;
    }

    private fill(
        this: mut<Ownership>,
        held: mut<Holdings>,
        subject: SubjectId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        const before = stateOf(this.records.subjects, held, subject);
        if (this.lacking || this.refused) {
            if (!whole(before)) {
                setState(this.records.subjects, held, subject, maybe());
            }
            return true;
        }
        if (!this.charge(this.records.subjects.parts(subject) + this.known.count(), operation, reports)) {
            return false;
        }
        if (!whole(before)) {
            if (!acquire(this.records, held, subject, operation, reports)) {
                return false;
            }
            if (this.recorded(subject) && !is<Write>(this.body.row(operation).operation)) {
                this.records.note(new Fill(subject, operation, before));
            }
        }
        setState(this.records.subjects, held, subject, full());
        settle(this.records.subjects, held, subject);
        this.known.put(this.records, held, subject);
        return true;
    }

    // Replacement already records occupancy. Only a tracked duty or field needs a separate change.
    private recorded(subject: SubjectId): boolean {
        return (
            is<FieldSubject>(this.records.subjects.at(subject)) ||
            !this.records.subjects.duty(subject).same(dutyNothing)
        );
    }

    leave(this: mut<Ownership>, held: mut<Holdings>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        const kept = this.records.recording;
        // A value that is not there does not get out, so the edge has no finding of its own.
        if (this.unfounded(held, edge)) {
            this.records.recording = kept.withoutFindings();
        }
        const admitted = this.release(held, scope, edge, reports);
        this.records.recording = kept;
        return admitted;
    }

    // Whether this is a return whose value was refused.
    private unfounded(held: Holdings, edge: Edge): boolean {
        const result = givenBy(this.body, edge);
        return result !== null && !this.readable(held, result);
    }

    private release(this: mut<Ownership>, held: Holdings, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        const waited = this.abandoned;
        this.abandoned = noReleases();
        const result = this.records.scopes.builds ? givenBy(this.body, edge) : null;
        if (result !== null && this.body.rows.slots.at(result).scope.same(scope)) {
            this.complete(held, result, edge.operation);
        }
        if (scope.same(rootScope())) {
            keepCaptures(this.records, this.body, held, edge);
            this.escapes.leave(
                edge,
                this.records.recording.failedEnd,
                this.records.recording.closing,
                this.records.recording.point,
                null,
            );
        }
        let call = new Request(scope, edge, reports, this.records.recording.failedEnd);
        const own = this.standing.departing(this.records, held, call);
        if (own === null) {
            return false;
        }
        const releases = this.records.lists.append(waited, own);
        // Every reached exit has an answer, including zero-work and empty exits.
        this.records.note(new Departure(scope, edge, releases, held.logged(), waited));
        this.spill(scope, edge, releases);
        return true;
    }

    // Notes that a release can fail while no error is on its way.
    private spill(this: mut<Ownership>, scope: ScopeId, edge: Edge, releases: ListId): void {
        this.spilling = false;
        if (!this.fallible.any) {
            return;
        }
        const reason = this.fallible.list(this.records, releases);
        if (reason === 0) {
            return;
        }
        this.fallible.departure(scope, edge.operation);
        if (!edge.way.same(wayCompleted) && !edge.way.same(wayLeft) && !edge.way.same(wayClosed)) {
            return;
        }
        this.fallible.note(scope, edge.operation, this.records.recording.point, reason);
        if (scope.same(rootScope())) {
            this.escapes.leave(edge, true, this.records.recording.closing, this.records.recording.point, reason);
        }
        this.records.spilled = edge.way.same(wayCompleted)
            ? this.records.evidence.span(this.records.scopes.closing(this.body, scope))
            : this.records.span(edge.operation);
        this.spilling = true;
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean {
        if (scope === null && is<Await | Yield | Advance>(this.body.row(operation).operation)) {
            return this.fallible.atPoint(scope, operation, this.records.recording.point);
        }
        return this.spilling;
    }

    // From here on a hole is a new finding, also on an edge that has another one.
    record(this: mut<Ownership>, recording: Recording): void {
        this.records.recording = recording;
        this.records.holed = null;
    }

    // An error owes nothing, so nobody has to know later whether it is still there.
    arrive(
        this: mut<Ownership>,
        held: mut<Holdings>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        const slot = waiting.slot;
        const edge = waiting.edge;
        if (slot !== null && waiting.failing) {
            setState(this.records.subjects, held, this.records.subjects.slot(slot), full());
        } else if (slot !== null && edge !== null) {
            const writer = this.writers.at(edge.operation.position);
            if (writer !== 0) {
                this.records.returns.wait(slot, new Id<OperationRow>(writer - 1));
            }
        }
        if (waiting.waits) {
            this.records.note(new FinalizerEntry(protect, held.logged()));
            if (edge !== null) {
                this.records.note(new Pause(protect, edge, slot));
            }
        }
        return true;
    }

    resume(
        this: mut<Ownership>,
        held: mut<Holdings>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        const slot = waiting.slot;
        if (waiting.failing && slot !== null) {
            const subject = this.records.subjects.slot(slot);
            setState(this.records.subjects, held, subject, empty());
            settle(this.records.subjects, held, subject);
        }
        return true;
    }

    // An object that the body builds does not come from the return. It is still under construction.
    abandon(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        if (this.records.scopes.builds) {
            return true;
        }
        const subject = this.records.subjects.slot(slot);
        if (!present(stateOf(this.records.subjects, held, subject))) {
            return true;
        }
        const kept = this.records.recording;
        if (this.unfounded(held, edge)) {
            this.records.recording = kept.withoutFindings();
        }
        const own = abandoning(this.records, held, subject, edge);
        this.records.recording = kept;
        this.abandoned = this.records.lists.append(this.abandoned, own);
        setState(this.records.subjects, held, subject, empty());
        settle(this.records.subjects, held, subject);
        return true;
    }

    // A constructor keeps its receiver through handlers and finalizers.
    // A failed root end prevents delivery and ends it as on any escaping error.
    lose(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        const building = this.records.scopes.builds;
        if (building && !scope.same(rootScope())) {
            return true;
        }
        const subject = this.records.subjects.slot(slot);
        if (!present(stateOf(this.records.subjects, held, subject))) {
            return true;
        }
        if (!this.charge(1 + this.records.subjects.parts(subject), edge.operation, reports)) {
            return false;
        }
        let own: ListId;
        if (building) {
            let call = new Request(scope, edge, reports, true);
            const end = contribution(this.records, held, subject, call);
            if (end === null) {
                return false;
            }
            own = end;
        } else {
            const kept = this.records.recording;
            if (!this.readable(held, slot)) {
                this.records.recording = kept.withoutFindings();
            }
            own = abandoning(this.records, held, subject, edge);
            this.records.recording = kept;
            this.records.returns.lose(edge.operation);
        }
        if (!own.same(noReleases())) {
            this.records.note(new Departure(scope, edge, own, null, own));
        }
        setState(this.records.subjects, held, subject, empty());
        settle(this.records.subjects, held, subject);
        return true;
    }

    end(key: SubjectId): OperationId | null {
        const slot = this.records.subjects.root(key);
        return this.records.scopes.end(this.body.rows.slots.at(slot).scope);
    }

    // Nothing outside refers to the owners of a scope.
    quit(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    forget(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        const count = this.records.scopes.count(scope);
        if (!this.charge(count + this.records.subjects.scopeParts(scope), operation, reports)) {
            return false;
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const subject = this.records.scopes.at(scope, position);
            held.set(subject, null);
            settle(this.records.subjects, held, subject);
        }
        return true;
    }

    enter(this: mut<Ownership>, held: mut<Holdings>, choice: OperationId, taken: boolean): void {
        let next = this.conditions.way(choice, taken).first;
        while (next !== null) {
            const found = this.conditions.at(next);
            this.learn(held, found);
            next = found.rest;
        }
    }

    private learn(this: mut<Ownership>, held: mut<Holdings>, found: Found): void {
        const target = this.records.subjects.target(found.place);
        if (target === null || !this.records.subjects.varies(target.subject)) {
            return;
        }
        const state = stateOf(this.records.subjects, held, target.subject);
        if (whole(state)) {
            setState(this.records.subjects, held, target.subject, lesser(state, found.state));
        }
    }

    mark(): uint32 {
        return this.records.journal.count();
    }
    rewind(this: mut<Ownership>, mark: uint32): void {
        this.records.rewind(mark);
    }

    merge(this: mut<Ownership>, key: SubjectId, left: Id<State> | null, right: Id<State> | null): Id<State> | null {
        return mergedHolding(this.records.subjects, key, left, right);
    }
}
