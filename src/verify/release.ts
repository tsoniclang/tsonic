import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { Leave, ReturnExit } from "../core/control.js";
import { type Edge, wayCompleted, wayLeft, wayReleased } from "../core/edge.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import type { PlaceId } from "../core/place.js";
import { InputSlot, Slot } from "../core/slot.js";
import { issueFINISH02, issueMOVE02 } from "../diagnostics/codes.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import { ordered, remaining } from "./arrival.js";
import { dutyFinish, dutyNothing, dutyPlain, dutyRelease } from "./evidence.js";
import { hole, stateOf } from "./holdings.js";
import { Misuse } from "./journal.js";
import { type ListId, type ListRow, noReleases } from "./lists.js";
import type { Holdings, Records } from "./records.js";
import { empty, full, maybe, present, type State, type StateId, unfinished } from "./state.js";
import type { Subject, SubjectId } from "./subjects.js";

// Where the releases are asked for.
class Request {
    readonly site: Span;
    readonly edge: Edge;
    reports: mut<Reports, reports>;

    constructor(site: Span, edge: Edge, reports: mut<Reports>) {
        this.site = site;
        this.edge = edge;
        this.reports = reports;
    }

    // The normal end of a scope.
    normal(): boolean { return this.edge.way.same(wayCompleted); }
}

class Loss implements ImplicitlyCopyable {
    readonly site: Span;
    readonly related: Span;

    constructor(site: Span, related: Span) {
        this.site = site;
        this.related = related;
    }
}

// The receiver of a `@finish` method. Its fields end one by one.
function terminal(records: Records, subject: SubjectId): boolean {
    const role = records.body.rows.slots.at(records.subjects.root(subject)).role;
    return is<InputSlot>(role) && role.position === 0 && records.evidence.terminal();
}

// A temporary has no brace, so at the normal end of its scope the finding is where it was filled.
function lossAt(records: Records, subject: SubjectId, call: Request): Loss {
    const slot = records.subjects.root(subject);
    const result = records.body.result;
    const own = result !== null && result.same(slot) && records.returned !== null;
    const filler = own || records.body.rows.slots.at(slot).name !== null ? null : records.scopes.filler(slot);
    const filled = filler === null ? call.site : records.span(filler);
    return new Loss(call.normal() ? filled : call.site, records.source(subject, filled));
}

// Somebody had to finish this value before.
function abandoned(records: mut<Records>, subject: SubjectId, call: Request): void {
    const loss = lossAt(records, subject, call);
    records.blame(new Misuse(issueFINISH02, loss.site, loss.related));
}

// The release of a slot or a field that can be there.
function single(records: mut<Records>, held: Holdings, subject: SubjectId, call: Request): ListId {
    const duty = records.subjects.duty(subject);
    if (duty.same(dutyNothing)) return noReleases();
    if (duty.same(dutyFinish)) {
        abandoned(records, subject, call);
        return noReleases();
    }
    const flagged = stateOf(records.subjects, held, subject).same(maybe());
    return records.lists.owner(subject, flagged);
}

// The fields of an unfinished object in order of declaration, and the state of each one.
class Fields {
    readonly object: SubjectId;
    subjects: IdList<Subject>;
    states: IdList<State>;

    constructor(object: SubjectId) {
        this.object = object;
        this.subjects = new IdList<Subject>();
        this.states = new IdList<State>();
    }

    some(state: StateId): boolean {
        for (let position: uint32 = 0; position < this.states.count(); position += 1) {
            if (this.states.at(position).same(state)) return true;
        }
        return false;
    }

    // How many fields can be missing.
    unsure(): uint32 {
        let count: uint32 = 0;
        for (let position: uint32 = 0; position < this.states.count(); position += 1) if (this.missing(position)) count += 1;
        return count;
    }

    missing(position: uint32): boolean { return !this.states.at(position).same(full()); }
}

function fieldsOf(records: mut<Records>, held: Holdings, object: SubjectId): Fields {
    let fields = new Fields(object);
    const count = records.subjects.fieldCount(object);
    for (let position: uint32 = 0; position < count; position += 1) {
        const field = records.subjects.field(object, position);
        fields.subjects.append(field);
        fields.states.append(stateOf(records.subjects, held, field));
    }
    return move(fields);
}

// The fields that are there, without the hook of the object. If `without` is a field that can be missing, this list is
// for the paths on which it is missing and those before it are there.
function parts(records: mut<Records>, held: Holdings, fields: Fields, without: uint32 | null, call: mut<Request>): ListId | null {
    let order = new IdList<Subject>();
    let sure = new Uint32Vector(0xffff_ffff);
    let plain = new IdList<ListRow>();
    for (let position: uint32 = 0; position < fields.subjects.count(); position += 1) {
        const field = fields.subjects.at(position);
        const state = fields.states.at(position);
        const duty = records.subjects.duty(field);
        if (!present(state) || (without !== null && without === position)) continue;
        const known = state.same(full()) || (without !== null && position < without);
        if (duty.same(dutyPlain)) plain.append(records.lists.owner(field, !known));
        if (!duty.same(dutyRelease)) continue;
        order.append(field);
        sure.append(known ? 1 : 0);
    }
    const work = order.count() * order.count() + fields.subjects.count();
    if (!call.reports.admitWork(chargeFlow, work, call.site)) return null;
    const rest = remaining(records.subjects, held, move(order), move(sure));
    const list = ordered(records.subjects, records.lists, move(rest), call.site, call.reports);
    if (list === null) return null;
    const after = records.lists.join(move(plain));
    return records.lists.append(list, after);
}

// If all fields are there, the object has one owner and its hook runs. Otherwise only its parts are released.
function unfinishedObject(records: mut<Records>, held: Holdings, object: SubjectId, call: mut<Request>): ListId | null {
    const fields = fieldsOf(records, held, object);
    const duty = records.subjects.duty(object);
    const unsure = fields.unsure();
    const whole = unsure === 0;
    for (let position: uint32 = 0; position < fields.subjects.count(); position += 1) {
        const field = fields.subjects.at(position);
        // If only this field can be missing, it is there together with the whole object.
        const others = fields.missing(position) ? unsure - 1 : unsure;
        if (others === 0 || !present(fields.states.at(position))) continue;
        if (records.subjects.duty(field).same(dutyFinish)) abandoned(records, field, call);
    }
    if (duty.same(dutyFinish) && !fields.some(empty())) abandoned(records, object, call);
    if (whole && duty.same(dutyRelease)) return records.lists.owner(object, false);
    if (!duty.same(dutyRelease) || fields.some(empty())) return parts(records, held, fields, null, call);
    // From the last field that can be missing to the first one.
    let result = records.lists.owner(object, false);
    for (let position = fields.subjects.count(); position > 0; position -= 1) {
        if (!fields.states.at(position - 1).same(maybe())) continue;
        const partial = parts(records, held, fields, position - 1, call);
        if (partial === null) return null;
        const flag = fields.subjects.at(position - 1);
        result = records.lists.fork(flag, result, partial);
    }
    return result;
}

function reported(records: Records, edge: Edge): boolean {
    const last = records.holed;
    return last !== null && last.same(edge);
}

// The release of an owner that is not in construction.
function owner(records: mut<Records>, held: Holdings, subject: SubjectId, call: Request): ListId {
    if (!present(stateOf(records.subjects, held, subject))) return noReleases();
    const missing = hole(records.subjects, held, subject);
    if (missing === null) return single(records, held, subject, call);
    lost(records, missing, call);
    return noReleases();
}

// One hole is enough for each edge.
function lost(records: mut<Records>, missing: SubjectId, call: Request): void {
    if (!reported(records, call.edge)) {
        const loss = lossAt(records, missing, call);
        records.misuse(issueMOVE02, loss.site, missing);
    }
    if (records.recording.findings) records.holed = call.edge;
}

// The hook of the receiver does not run and the object itself owes nothing. Only a field that has to be finished can be
// missing.
function ending(records: mut<Records>, held: Holdings, object: SubjectId, call: Request): ListId {
    let list = new IdList<ListRow>();
    for (let position = records.subjects.fieldCount(object); position > 0; position -= 1) {
        const field = records.subjects.field(object, position - 1);
        const finished = records.subjects.duty(field).same(dutyFinish);
        if (finished || stateOf(records.subjects, held, field).same(full())) list.append(owner(records, held, field, call));
        else lost(records, field, call);
    }
    return records.lists.join(move(list));
}

// The caller owns the result.
export function given(records: Records, subject: SubjectId, edge: Edge): boolean {
    const result = records.body.result;
    if (result === null || !edge.way.same(wayLeft) || !records.subjects.root(subject).same(result)) return false;
    return returning(records.body, edge.operation);
}

function returning(body: Body, id: OperationId): boolean {
    const operation = body.rows.operations.at(id).operation;
    return is<Leave>(operation) && is<ReturnExit>(operation.exit);
}

// A release has failed after a return. The list of the return itself has everything except the result.
function undelivered(records: Records, subject: SubjectId): boolean {
    const result = records.body.result;
    return result !== null && records.subjects.root(subject).same(result);
}

// Where an edge has gone out of the scope. A release that has failed gives its own position.
function siteOf(records: Records, scope: ScopeId, edge: Edge): Span {
    if (edge.way.same(wayCompleted)) return records.evidence.span(records.scopes.closing(records.body, scope));
    const spilled = records.spilled;
    return spilled !== null && edge.way.same(wayReleased) ? spilled : records.span(edge.operation);
}

// What one owner releases that can be there. Null if the work is refused.
function contribution(records: mut<Records>, held: Holdings, subject: SubjectId, call: mut<Request>): ListId | null {
    if (stateOf(records.subjects, held, subject).same(unfinished())) return unfinishedObject(records, held, subject, call);
    if (terminal(records, subject)) return ending(records, held, subject, call);
    return owner(records, held, subject, call);
}

// What this scope releases if control goes out of it by the edge. Null if the work is refused.
export function departing(records: mut<Records>, held: Holdings, scope: ScopeId, edge: Edge, reports: mut<Reports>): ListId | null {
    const site = siteOf(records, scope, edge);
    const late = edge.way.same(wayReleased) && returning(records.body, edge.operation);
    let call = new Request(site, edge, reports);
    const count = records.scopes.owning(scope).count();
    let list = new IdList<ListRow>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const subject = records.scopes.owning(scope).at(position);
        const state = stateOf(records.subjects, held, subject);
        const there = present(state) && !given(records, subject, edge) && !(late && !undelivered(records, subject));
        const parts: uint32 = there ? records.subjects.parts(subject) : 0;
        if (!call.reports.admitWork(chargeFlow, 1 + parts, site)) return null;
        if (!there) continue;
        const own = contribution(records, held, subject, call);
        if (own === null) return null;
        list.append(own);
    }
    return records.lists.join(move(list));
}

// A result that waited for a finalizer, and the edge goes on inside the body or carries an error.
export function abandoning(records: mut<Records>, subject: SubjectId, edge: Edge): ListId {
    const duty = records.subjects.duty(subject);
    if (duty.same(dutyNothing)) return noReleases();
    if (!duty.same(dutyFinish)) return records.lists.owner(subject, true);
    const site = records.span(edge.operation);
    const related = records.source(subject, site);
    records.blame(new Misuse(issueFINISH02, site, related));
    return noReleases();
}

// What a write to a slot or a field releases before it stores. The object has no hole.
export function replaced(records: mut<Records>, held: Holdings, subject: SubjectId, operation: OperationId): ListId {
    const state = stateOf(records.subjects, held, subject);
    const duty = records.subjects.duty(subject);
    if (!present(state) || duty.same(dutyNothing)) return noReleases();
    if (!duty.same(dutyFinish)) return records.lists.owner(subject, state.same(maybe()));
    const site = records.span(operation);
    const related = records.source(subject, site);
    records.blame(new Misuse(issueFINISH02, site, related));
    return noReleases();
}

// The same for a part that has no state of its own.
export function replacedPart(records: mut<Records>, place: PlaceId, operation: OperationId): ListId {
    const duty = records.evidence.duty(records.body.rows.places.at(place).type);
    if (duty.same(dutyNothing)) return noReleases();
    if (!duty.same(dutyFinish)) return records.lists.part(place, duty.same(dutyPlain));
    const root = records.body.rows.places.at(place).root;
    const site = records.span(operation);
    const related = is<Id<Slot>>(root) ? records.source(records.subjects.slot(root), site) : site;
    records.blame(new Misuse(issueFINISH02, site, related));
    return noReleases();
}
