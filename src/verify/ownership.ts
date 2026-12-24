import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { type Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { ArrayBuild, Begin, ClosureBuild, Complete } from "../core/build.js";
import { Call, elementUse } from "../core/call.js";
import { Find, Test } from "../core/compute.js";
import { Leave, Advance, Yield } from "../core/control.js";
import { type Edge, wayCompleted, wayLeft, wayReleased } from "../core/edge.js";
import { Inputs, resultOf, returnedTo, partSlots } from "../core/inputs.js";
import { rootScope, type ScopeId } from "../core/marks.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import type { Parts } from "../core/parts.js";
import { ArmStep, FieldStep, type PlaceId, type Step } from "../core/place.js";
import type { Run } from "../core/run.js";
import { isResult, type Slot, type SlotId } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import { issueARROW02, issueFIELD01, issueFIELD03, issueFIELD05, issueLOCAL01, issueMOVE02 } from "../diagnostics/codes.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Course } from "./course.js";
import { dutyFinish, dutyNothing, dutyRelease } from "./evidence.js";
import { Fallible } from "./fallible.js";
import { hole, setState, settle, stateOf, usual } from "./holdings.js";
import { Idleness } from "./idle.js";
import { Departure, Drain, Fill, Misuse, Pause, Replacement } from "./journal.js";
import { Escapes } from "./escapes.js";
import { type ListId, noReleases } from "./lists.js";
import type { Recording } from "./recording.js";
import { type Holdings, Records } from "./records.js";
import { abandoning, replaced, replacedPart, Request } from "./release.js";
import { givenBy, returnOf } from "./returns.js";
import type { Rule } from "./rule.js";
import { Standing } from "./standing.js";
import { empty, full, idle, joined, maybe, possible, present, type State, unfinished, whole } from "./state.js";
import { ArrivalSubject, FieldSubject, type Subject, type SubjectId, type Target } from "./subjects.js";
import type { Suppliers } from "./suppliers.js";
import { enclosed, listed, refused, stored, delivered } from "./unfinished.js";
import type { Departing } from "./waiting.js";

// The place that an operation reads because the source names it.
function readPlace(operation: Operation): PlaceId | null {
    if (is<Copy>(operation)) return operation.place;
    if (is<Move>(operation)) return operation.place;
    if (is<Borrow>(operation)) return operation.place;
    if (is<Find>(operation)) return operation.map;
    return is<Test>(operation) ? operation.place : null;
}

// What each slot and each field holds.
export class Ownership implements Rule<Subject, State>, Merge<Subject, State> {
    private readonly body: borrow<Body, course>;
    records: origins<Records, course>;
    fallible: origins<Fallible, course | suppliers>;
    escapes: origins<Escapes, course>;
    // Whether the last releases can fail.
    private spilling: boolean;
    private standing: Standing;
    private idleness: Idleness;
    private inputs: Inputs;
    // The value of a slot that the current operation reads can be missing.
    private lacking: boolean;
    // The place that it names is wrong. It has been reported, except if the slot has no name.
    private refused: boolean;
    // The release of a result that nobody gets any more. It belongs to the scope that is left next.
    private abandoned: ListId;
    // The last operation that stored a result, and one more than that for each `Leave` with a return.
    private stored: OperationId | null;
    private writers: Uint32Vector;

    constructor(course: Course, suppliers: Suppliers) {
        const body: borrow<Body> = course.body;
        this.body = body;
        this.records = new Records(body, course.evidence, course.judges());
        this.fallible = new Fallible(course, suppliers);
        this.standing = new Standing(body, this.records.scopes);
        this.idleness = new Idleness(body);
        this.escapes = new Escapes(course);
        this.spilling = false;
        this.inputs = new Inputs();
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

    private receive(held: mut<Holdings>, slots: Run<Slot>): void {
        for (let position: uint32 = 0; position < slots.count; position += 1) {
            const slot = this.body.rows.pool.at(slots, position);
            held.set(this.records.subjects.slot(slot), full());
        }
    }

    private readable(held: Holdings, slot: SlotId): boolean {
        const state = stateOf(this.records.subjects, held, this.records.subjects.slot(slot));
        return whole(state) || state.same(unfinished());
    }

    private refuse(this: mut<Ownership>, code: DiagnosticCode, site: Span, subject: SubjectId): void {
        this.refused = true;
        this.records.misuse(code, site, subject);
    }

    // One unit was charged for the operation. This is for the parts of the subjects that it touches.
    private charge(work: uint32, operation: OperationId, reports: mut<Reports>): boolean {
        return work === 0 || reports.spend(work) || reports.admitWork(chargeFlow, work, this.records.span(operation));
    }

    skips(operation: OperationId): boolean { return false; }

    take(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        this.inputs.read(this.body.rows, row);
        this.lacking = false;
        this.refused = false;
        this.spilling = false;
        let work: uint32 = 0;
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const slot = this.inputs.at(position).slot;
            if (this.inputs.at(position).taken) work += this.records.subjects.parts(this.records.subjects.slot(slot));
            if (!this.readable(held, slot)) this.miss(slot, operation);
        }
        const read = readPlace(row);
        work += this.touched(row, read);
        if (!this.charge(work, operation, reports)) return false;
        if (read !== null) this.examine(held, read, operation, false);
        else if (is<Write>(row)) this.replace(held, row, operation);
        else if (is<Complete>(row)) this.complete(held, row.object, operation);
        else if (is<Leave>(row)) {
            const stored = this.stored;
            if (stored !== null) this.writers.replace(operation.position, stored.position + 1);
        }
        this.drain(held, operation);
        if (is<Move>(row)) this.moveOut(held, row, operation);
        else if (is<Borrow>(row) && row.access.mutable()) this.rouse(held, row.place);
        this.idleness.follow(this.body, row, operation);
        if (is<Call>(row)) {
            stored(this.records, this.body, row, operation);
            this.shorten(row, operation);
        } else if (is<ArrayBuild>(row)) listed(this.records, row.type, operation);
        else if (is<ClosureBuild>(row)) enclosed(this.records, this.body, row);
        else if (is<Yield | Advance>(row)) this.deliver(row, operation);
        return true;
    }

    // An item of an asynchronous sequence can be left behind before somebody has taken it.
    private deliver(this: mut<Ownership>, row: Yield | Advance, operation: OperationId): void {
        const waits = is<Advance>(row) ? row.waits : this.records.evidence.form().waits;
        const item = is<Advance>(row) ? row.result : row.value;
        if (waits && is<Id<Slot>>(item)) delivered(this.records, this.body, item, operation);
    }

    // The parts of the place that the operation reads or replaces, or of the object that it completes.
    private touched(this: mut<Ownership>, row: Operation, read: PlaceId | null): uint32 {
        if (is<Complete>(row)) return this.records.subjects.fieldCount(this.records.subjects.slot(row.object));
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
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const input = this.inputs.at(position);
            const subject = this.records.subjects.slot(input.slot);
            if (input.taken) this.clear(held, subject, operation);
        }
    }

    private clear(this: mut<Ownership>, held: mut<Holdings>, subject: SubjectId, operation: OperationId): void {
        setState(this.records.subjects, held, subject, empty());
        settle(this.records.subjects, held, subject);
        if (this.recorded(subject)) this.records.note(new Drain(subject, operation));
    }

    private moveOut(this: mut<Ownership>, held: mut<Holdings>, row: Move, operation: OperationId): void {
        const target = this.records.subjects.target(row.place);
        if (target === null) throw new Error("A constant is moved");
        if (!target.whole && !this.payload(row.place)) throw new Error("A value is moved out of a place that does not own it");
        const subject = target.subject;
        // A move that is refused leaves everything as it was. The value can be put in order afterwards.
        if (!this.lacking && !this.refused) this.clear(held, subject, operation);
    }

    // Somebody can put another value into the place now.
    private rouse(this: mut<Ownership>, held: mut<Holdings>, place: PlaceId): void {
        const target = this.records.subjects.target(place);
        if (target === null) return;
        let open = new IdList<Subject>();
        open.append(target.subject);
        while (open.count() !== 0) {
            const subject = open.pop();
            if (stateOf(this.records.subjects, held, subject).same(idle())) setState(this.records.subjects, held, subject, full());
            let part = this.records.subjects.firstBelow(subject);
            while (part !== null) {
                open.append(part);
                part = this.records.subjects.next(part);
            }
        }
    }

    // Whether the place is a union with a state, seen as one of its arms.
    private payload(id: PlaceId): boolean {
        const steps = this.body.rows.places.at(id).steps;
        let arm = false;
        for (let position: uint32 = 0; position < steps.count; position += 1) {
            const step: Step = this.body.rows.steps.at(this.body.rows.pool.at(steps, position));
            if (is<ArmStep>(step)) arm = true;
            else if (arm || !is<FieldStep>(step)) return false;
        }
        return arm;
    }

    // Everything on the way to the place has to be there, and for a read also the place and its parts.
    private examine(this: mut<Ownership>, held: Holdings, place: PlaceId, operation: OperationId, written: boolean): Target | null {
        const target = this.records.subjects.target(place);
        if (target === null) return null;
        const root = this.records.subjects.root(target.subject);
        const start = this.records.subjects.slot(root);
        const stored = written && target.whole;
        if (!this.readable(held, root) || (stored && start.same(target.subject))) return target;
        const early = stateOf(this.records.subjects, held, start).same(unfinished());
        if (early && start.same(target.subject)) {
            if (!target.whole) return target;
            const method = this.records.evidence.method(this.body.rows.operations.at(operation).origin);
            if (method !== null && this.lends(held, start, operation)) return target;
            this.refused = true;
            const site = this.records.span(operation);
            this.records.blame(Misuse.plain(issueFIELD03, site, method));
            return target;
        }
        const missing = this.missing(held, target.subject, stored);
        if (missing === null) return target;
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
            if (wanted && !whole(stateOf(this.records.subjects, held, at))) found = at;
            at = this.records.subjects.object(at);
        }
        return found !== null || stored ? found : hole(this.records.subjects, held, subject);
    }

    // The old value ends before the new one is stored.
    private replace(this: mut<Ownership>, held: Holdings, row: Write, operation: OperationId): void {
        const target = this.examine(held, row.place, operation, true);
        if (target === null) return;
        if (this.lacking || this.refused) {
            this.presume(row, operation);
            return;
        }
        if (!target.whole) {
            const releases = replacedPart(this.records, row.place, operation);
            this.supersede(operation, releases);
            return;
        }
        const missing = present(stateOf(this.records.subjects, held, target.subject))
            ? hole(this.records.subjects, held, target.subject) : null;
        if (missing !== null) {
            const site = this.records.evidence.place(this.body.rows.operations.at(operation).origin);
            this.refuse(issueMOVE02, site, missing);
            this.presume(row, operation);
            return;
        }
        const releases = replaced(this.records, held, target.subject, operation);
        this.supersede(operation, releases);
    }

    // The store is refused as it was reached here. It can be right for a type that does not take one of the ways.
    private presume(this: mut<Ownership>, row: Write, operation: OperationId): void {
        if (!this.fallible.type(this.body.rows.places.at(row.place).type)) return;
        if (this.records.judges) this.fallible.note(null, operation);
        else this.spillAt(operation);
    }

    private supersede(this: mut<Ownership>, operation: OperationId, releases: ListId): void {
        if (releases.same(noReleases())) return;
        this.records.note(new Replacement(operation, releases));
        if (this.fallible.list(this.records, releases)) this.spillAt(operation);
    }

    // Elements of a list are released when the operation is complete otherwise.
    private shorten(this: mut<Ownership>, row: Call, operation: OperationId): void {
        const target = elementUse(row.target);
        if (target === null || !target.operation.effect.elements.releases) return;
        const type = this.records.evidence.element(target.type);
        if (type !== null && this.fallible.type(type)) this.spillAt(operation);
    }

    private spillAt(this: mut<Ownership>, operation: OperationId): void {
        this.fallible.note(null, operation);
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
            if (!whole(stateOf(this.records.subjects, held, field))) this.records.misuse(issueFIELD01, site, field);
        }
    }

    give(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        const result = resultOf(row);
        if (is<Begin>(row)) return this.start(held, row, operation, reports);
        if (is<Complete>(row)) {
            const object = this.records.subjects.slot(row.object);
            return this.fill(held, object, operation, reports);
        }
        if (result !== null) {
            const subject = this.records.subjects.slot(result);
            if (this.owned(held, subject)) throw new Error("A temporary owner is filled twice");
            const back = returnedTo(row);
            const again = back === null ? null : this.records.subjects.slot(back);
            if (again !== null && !this.fill(held, again, operation, reports)) return false;
            return this.fill(held, subject, operation, reports);
        }
        if (is<Parts>(row)) return this.divide(held, row, operation, reports);
        if (!is<Write>(row)) return true;
        const target = this.records.subjects.target(row.place);
        if (target === null || !target.whole) return true;
        const root = this.records.subjects.root(target.subject);
        const all = this.records.subjects.slot(root).same(target.subject);
        if (all && isResult(this.body.rows.slots.at(root))) this.stored = operation;
        return this.fill(held, target.subject, operation, reports);
    }

    private divide(this: mut<Ownership>, held: mut<Holdings>, row: Parts, operation: OperationId, reports: mut<Reports>): boolean {
        const slots = partSlots(this.body.rows, row);
        for (let position: uint32 = 0; position < slots.count(); position += 1) {
            const subject = this.records.subjects.slot(slots.at(position));
            if (this.owned(held, subject)) throw new Error("A temporary owner is filled twice");
            if (!this.fill(held, subject, operation, reports)) return false;
        }
        return true;
    }

    private owned(held: Holdings, subject: SubjectId): boolean {
        return !this.records.subjects.duty(subject).same(dutyNothing) && present(stateOf(this.records.subjects, held, subject));
    }

    // An object without any of its fields.
    private start(this: mut<Ownership>, held: mut<Holdings>, row: Begin, operation: OperationId, reports: mut<Reports>): boolean {
        const object = this.records.subjects.slot(row.result);
        if (this.owned(held, object)) throw new Error("An object is begun twice");
        const count = this.records.subjects.fieldCount(object);
        const site = this.records.span(operation);
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        settle(this.records.subjects, held, object);
        held.set(object, unfinished());
        for (let position: uint32 = 0; position < count; position += 1) {
            held.set(this.records.subjects.field(object, position), empty());
        }
        return true;
    }

    private fill(this: mut<Ownership>, held: mut<Holdings>, subject: SubjectId, operation: OperationId,
        reports: mut<Reports>): boolean {
        const before = stateOf(this.records.subjects, held, subject);
        if (this.lacking || this.refused) {
            if (!whole(before)) setState(this.records.subjects, held, subject, maybe());
            return true;
        }
        if (!this.charge(this.records.subjects.parts(subject), operation, reports)) return false;
        if (!whole(before)) {
            if (!this.follow(held, subject, operation, reports)) return false;
            if (this.recorded(subject)) this.records.note(new Fill(subject, operation, before));
        }
        setState(this.records.subjects, held, subject, full());
        settle(this.records.subjects, held, subject);
        return true;
    }

    // Nobody asks later how a slot was filled that owes nothing.
    private recorded(subject: SubjectId): boolean {
        return is<FieldSubject>(this.records.subjects.at(subject)) || !this.records.subjects.duty(subject).same(dutyNothing);
    }

    // A field of an unfinished object comes after those that can be there already.
    private follow(this: mut<Ownership>, held: mut<Holdings>, subject: SubjectId, operation: OperationId,
        reports: mut<Reports>): boolean {
        const object = this.records.subjects.object(subject);
        if (object.same(subject) || !stateOf(this.records.subjects, held, object).same(unfinished())) return true;
        if (!this.records.subjects.duty(subject).same(dutyRelease)) return true;
        const count = this.records.subjects.fieldCount(object);
        const site = this.records.span(operation);
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        for (let position: uint32 = 0; position < count; position += 1) {
            const other = this.records.subjects.field(object, position);
            if (other.same(subject) || !this.records.subjects.duty(other).same(dutyRelease)) continue;
            if (!present(stateOf(this.records.subjects, held, other))) continue;
            held.set(this.records.subjects.arrival(other, subject), possible());
        }
        return true;
    }

    // The next call of the closure needs everything that it owns.
    private keepCaptures(this: mut<Ownership>, held: Holdings, edge: Edge): void {
        if (this.records.evidence.singleUseRoot()) return;
        for (let position: uint32 = 0; position < this.body.captures.count; position += 1) {
            const slot = this.body.rows.pool.at(this.body.captures, position);
            // The arrow was refused for this value.
            if (refused(this.records, this.body, slot)) continue;
            const subject = this.records.subjects.slot(slot);
            const there = whole(stateOf(this.records.subjects, held, subject));
            if (there && hole(this.records.subjects, held, subject) === null) continue;
            const site = this.records.span(edge.operation);
            const related = this.records.source(subject, site);
            this.records.blame(Misuse.plain(issueARROW02, site, related));
        }
    }

    leave(this: mut<Ownership>, held: Holdings, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        const kept = this.records.recording;
        // A value that is not there does not get out, so the edge has no finding of its own.
        if (this.unfounded(held, edge)) this.records.recording = kept.withoutFindings();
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
        if (result !== null && this.body.rows.slots.at(result).scope.same(scope)) this.complete(held, result, edge.operation);
        if (scope.same(rootScope())) {
            this.keepCaptures(held, edge);
            this.escapes.leave(edge);
        }
        let call = new Request(scope, edge, reports);
        const own = this.standing.departing(this.records, held, call);
        if (own === null) return false;
        const releases = this.records.lists.append(waited, own);
        // After a return only the result can be left, which is nobody's now.
        if (!releases.same(noReleases()) || !this.returned(edge)) this.records.note(new Departure(scope, edge, releases));
        this.spill(scope, edge, releases);
        return true;
    }

    private returned(edge: Edge): boolean { return edge.way.same(wayReleased) && returnOf(this.body, edge.operation) !== null; }

    // Notes that a release can fail while no error is on its way.
    private spill(this: mut<Ownership>, scope: ScopeId, edge: Edge, releases: ListId): void {
        this.spilling = false;
        if (!edge.way.same(wayCompleted) && !edge.way.same(wayLeft)) return;
        if (!this.fallible.any || !this.fallible.list(this.records, releases)) return;
        this.fallible.note(scope, edge.operation);
        this.records.spilled = edge.way.same(wayCompleted)
            ? this.records.evidence.span(this.records.scopes.closing(this.body, scope)) : this.records.span(edge.operation);
        this.spilling = true;
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean { return this.spilling; }

    // From here on a hole is a new finding, also on an edge that has another one.
    record(this: mut<Ownership>, recording: Recording): void {
        this.records.recording = recording;
        this.records.holed = null;
    }

    // An error owes nothing, so nobody has to know later whether it is still there.
    arrive(this: mut<Ownership>, held: mut<Holdings>, protect: OperationId, waiting: Departing, reports: mut<Reports>): boolean {
        const slot = waiting.slot;
        const edge = waiting.edge;
        if (edge === null) return true;
        if (slot !== null && waiting.failing) setState(this.records.subjects, held, this.records.subjects.slot(slot), full());
        else if (slot !== null) {
            const writer = this.writers.at(edge.operation.position);
            if (writer !== 0) this.records.returns.wait(slot, new Id<OperationRow>(writer - 1));
        }
        if (waiting.waits) this.records.note(new Pause(protect, edge, slot));
        return true;
    }

    resume(this: mut<Ownership>, held: mut<Holdings>, protect: OperationId, waiting: Departing, reports: mut<Reports>): boolean {
        return true;
    }

    // An object that the body builds does not come from the return. It is still under construction.
    abandon(this: mut<Ownership>, held: mut<Holdings>, scope: ScopeId, edge: Edge, slot: SlotId, reports: mut<Reports>): boolean {
        if (this.records.scopes.builds) return true;
        const subject = this.records.subjects.slot(slot);
        if (!present(stateOf(this.records.subjects, held, subject))) return true;
        const kept = this.records.recording;
        if (this.unfounded(held, edge)) this.records.recording = kept.withoutFindings();
        const own = abandoning(this.records, subject, edge);
        this.records.recording = kept;
        this.abandoned = this.records.lists.append(this.abandoned, own);
        setState(this.records.subjects, held, subject, empty());
        settle(this.records.subjects, held, subject);
        return true;
    }

    // The exit of the scope releases what is left after its own list, as that of the root scope does without a region. An error can
    // also come from further out, when the result has gone through the region, so the release asks a flag. An object that the body
    // builds is still there.
    lose(this: mut<Ownership>, held: mut<Holdings>, scope: ScopeId, edge: Edge, slot: SlotId, reports: mut<Reports>): boolean {
        if (this.records.scopes.builds) return true;
        const subject = this.records.subjects.slot(slot);
        if (!present(stateOf(this.records.subjects, held, subject))) return true;
        const kept = this.records.recording;
        if (!this.readable(held, slot)) this.records.recording = kept.withoutFindings();
        const own = abandoning(this.records, subject, edge);
        this.records.recording = kept;
        this.records.returns.lose(edge.operation);
        if (!own.same(noReleases())) this.records.note(new Departure(scope, edge, own));
        setState(this.records.subjects, held, subject, empty());
        settle(this.records.subjects, held, subject);
        return this.charge(1 + this.records.subjects.parts(subject), edge.operation, reports);
    }

    end(key: SubjectId): OperationId | null {
        const slot = this.records.subjects.root(key);
        return this.records.scopes.end(this.body.rows.slots.at(slot).scope);
    }

    // Nothing outside refers to the owners of a scope.
    quit(this: mut<Ownership>, held: mut<Holdings>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        return true;
    }

    forget(this: mut<Ownership>, held: mut<Holdings>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        const count = this.records.scopes.all(scope).count();
        let work = count;
        for (let position: uint32 = 0; position < count; position += 1) {
            const subject = this.records.scopes.all(scope).at(position);
            held.set(subject, null);
            settle(this.records.subjects, held, subject);
            work += this.records.subjects.parts(subject);
        }
        return this.charge(work, operation, reports);
    }

    enter(this: mut<Ownership>, held: mut<Holdings>, choice: OperationId, taken: boolean): void {
        const place = this.idleness.without(this.body, this.records.evidence, choice, taken);
        const target = place === null ? null : this.records.subjects.target(place);
        if (target === null || !target.whole || !this.records.subjects.duty(target.subject).same(dutyFinish)) return;
        const root = this.records.subjects.slot(this.records.subjects.root(target.subject));
        if (stateOf(this.records.subjects, held, root).same(unfinished())) return;
        if (!stateOf(this.records.subjects, held, target.subject).same(full())) return;
        setState(this.records.subjects, held, target.subject, idle());
    }

    mark(): uint32 { return this.records.journal.count(); }
    rewind(this: mut<Ownership>, mark: uint32): void { this.records.rewind(mark); }

    merge(this: mut<Ownership>, key: SubjectId, left: Id<State> | null, right: Id<State> | null): Id<State> | null {
        if (is<ArrivalSubject>(this.records.subjects.at(key))) return left === null ? right : left;
        const normal = usual(this.records.subjects, key);
        const state = joined(left === null ? normal : left, right === null ? normal : right);
        return state.same(normal) ? null : state;
    }
}
