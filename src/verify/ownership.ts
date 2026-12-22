import { Id } from "../base/id.js";
import type { Body } from "../core/body.js";
import { Begin, Complete } from "../core/build.js";
import { Test } from "../core/compute.js";
import type { Edge } from "../core/edge.js";
import { Inputs, resultOf } from "../core/inputs.js";
import type { ScopeId } from "../core/marks.js";
import type { Operation, OperationId } from "../core/operation.js";
import type { PlaceId } from "../core/place.js";
import type { Run } from "../core/run.js";
import type { Slot, SlotId } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import { issueFIELD01, issueFIELD03, issueFIELD05, issueLOCAL01, issueMOVE02 } from "../diagnostics/codes.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import { dutyNothing, dutyRelease, type Evidence } from "./evidence.js";
import { hole, setState, settle, stateOf, usual } from "./holdings.js";
import { Departure, Drain, Fill, Misuse, Replacement } from "./journal.js";
import { noReleases } from "./lists.js";
import { type Holdings, Records } from "./records.js";
import { departing, replaced, replacedPart } from "./release.js";
import type { Rule } from "./rule.js";
import { empty, full, joined, maybe, possible, present, type State, type StateId, unfinished } from "./state.js";
import { ArrivalSubject, FieldSubject, type Subject, type SubjectId, type Target } from "./subjects.js";

// The place that an operation reads because the source names it.
function readPlace(operation: Operation): PlaceId | null {
    if (is<Copy>(operation)) return operation.place;
    if (is<Move>(operation)) return operation.place;
    if (is<Borrow>(operation)) return operation.place;
    return is<Test>(operation) ? operation.place : null;
}

// What each slot and each field holds.
export class Ownership implements Rule<Subject, State>, Merge<Subject, State> {
    private readonly body: borrow<Body, body>;
    records: origins<Records, body | evidence>;
    private inputs: Inputs;
    // The value of a slot that the current operation reads can be missing.
    private lacking: boolean;
    // The place that it names is wrong. It has been reported, except if the slot has no name.
    private refused: boolean;

    constructor(body: Body, evidence: Evidence) {
        this.body = body;
        this.records = new Records(body, evidence);
        this.inputs = new Inputs();
        this.lacking = false;
        this.refused = false;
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
        return state.same(full()) || state.same(unfinished());
    }

    private refuse(this: mut<Ownership>, code: DiagnosticCode, site: Span, subject: SubjectId): void {
        this.refused = true;
        this.records.misuse(code, site, subject);
    }

    // One unit was charged for the operation. This is for the parts of the slots that it touches.
    private charge(work: uint32, operation: OperationId, reports: mut<Reports>): boolean {
        return work === 0 || reports.admitWork(chargeFlow, work, this.records.span(operation));
    }

    take(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        this.inputs.read(this.body.rows, row);
        this.lacking = false;
        this.refused = false;
        let work: uint32 = 0;
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const slot = this.inputs.at(position).slot;
            work += this.records.subjects.parts(slot);
            if (!this.readable(held, slot)) this.miss(slot, operation);
        }
        if (!this.charge(work, operation, reports)) return false;
        const read = readPlace(row);
        if (read !== null) this.examine(held, read, operation, false);
        else if (is<Write>(row)) this.replace(held, row, operation);
        else if (is<Complete>(row)) this.complete(held, row, operation);
        this.drain(held, operation);
        if (is<Move>(row)) this.moveOut(held, row, operation);
        return true;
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
        if (this.recorded(subject)) this.records.journal.add(new Drain(subject, operation));
    }

    private moveOut(this: mut<Ownership>, held: mut<Holdings>, row: Move, operation: OperationId): void {
        const target = this.records.subjects.target(row.place);
        if (target === null) return;
        const subject = target.subject;
        if (!this.lacking && !this.refused) {
            this.clear(held, subject, operation);
            return;
        }
        // The body is refused already. Its owner still has to end somewhere.
        const root = this.records.subjects.slot(this.records.subjects.root(subject));
        if (!present(stateOf(this.records.subjects, held, root))) return;
        const state = joined(stateOf(this.records.subjects, held, subject), empty());
        setState(this.records.subjects, held, subject, state);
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
            this.refused = true;
            const site = this.records.span(operation);
            this.records.journal.add(new Misuse(issueFIELD03, site, null));
            return target;
        }
        const missing = this.missing(held, target.subject, stored);
        if (missing === null) return target;
        const direct = this.records.subjects.object(missing).same(start);
        const origin = this.body.rows.operations.at(operation).origin;
        const site = early && direct ? this.records.evidence.member(origin, 0) : this.records.evidence.span(origin);
        this.refuse(early && direct ? issueFIELD05 : issueMOVE02, site, missing);
        return target;
    }

    // The outermost field on the way that can be missing, or else the first missing part inside. A field that is
    // written may be missing itself.
    private missing(held: Holdings, subject: SubjectId, stored: boolean): SubjectId | null {
        let found: SubjectId | null = null;
        let at = subject;
        while (is<FieldSubject>(this.records.subjects.at(at))) {
            const wanted = !stored || !at.same(subject);
            if (wanted && !stateOf(this.records.subjects, held, at).same(full())) found = at;
            at = this.records.subjects.object(at);
        }
        return found !== null || stored ? found : hole(this.records.subjects, held, subject);
    }

    // The old value ends before the new one is stored.
    private replace(this: mut<Ownership>, held: Holdings, row: Write, operation: OperationId): void {
        const target = this.examine(held, row.place, operation, true);
        if (target === null || this.lacking || this.refused) return;
        if (!target.whole) {
            const releases = replacedPart(this.records, row.place, operation);
            if (!releases.same(noReleases())) this.records.journal.add(new Replacement(operation, releases));
            return;
        }
        const missing = present(stateOf(this.records.subjects, held, target.subject))
            ? hole(this.records.subjects, held, target.subject) : null;
        if (missing !== null) {
            const site = this.records.span(operation);
            this.refuse(issueMOVE02, site, missing);
            return;
        }
        const releases = replaced(this.records, held, target.subject, operation);
        if (!releases.same(noReleases())) this.records.journal.add(new Replacement(operation, releases));
    }

    private complete(this: mut<Ownership>, held: Holdings, row: Complete, operation: OperationId): void {
        const object = this.records.subjects.slot(row.object);
        const count = this.records.subjects.fieldCount(object);
        const site = this.records.span(operation);
        for (let position: uint32 = 0; position < count; position += 1) {
            const field = this.records.subjects.field(object, position);
            if (!stateOf(this.records.subjects, held, field).same(full())) this.records.misuse(issueFIELD01, site, field);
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
            return this.fill(held, subject, operation, reports);
        }
        if (!is<Write>(row)) return true;
        const target = this.records.subjects.target(row.place);
        return target === null || !target.whole || this.fill(held, target.subject, operation, reports);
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
            if (!before.same(full())) setState(this.records.subjects, held, subject, maybe());
            return true;
        }
        if (!this.charge(this.records.subjects.parts(this.records.subjects.root(subject)), operation, reports)) return false;
        if (!before.same(full())) {
            if (!this.arrive(held, subject, operation, reports)) return false;
            if (this.recorded(subject)) this.records.journal.add(new Fill(subject, operation, before));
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
    private arrive(this: mut<Ownership>, held: mut<Holdings>, subject: SubjectId, operation: OperationId,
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

    leave(this: mut<Ownership>, held: Holdings, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        const releases = departing(this.records, held, scope, edge, reports);
        if (releases === null) return false;
        this.records.journal.add(new Departure(scope, edge, releases));
        return true;
    }

    forget(this: mut<Ownership>, held: mut<Holdings>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        const count = this.records.scopes.all(scope).count();
        let work = count;
        for (let position: uint32 = 0; position < count; position += 1) {
            const subject = this.records.scopes.all(scope).at(position);
            held.set(subject, null);
            settle(this.records.subjects, held, subject);
            work += this.records.subjects.parts(this.records.subjects.root(subject));
        }
        return this.charge(work, operation, reports);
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
