import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type Edge, wayCompleted, wayReleased } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { Advance, Yield } from "../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { InputSlot, Slot } from "../../core/storage/slot.js";
import type { Write } from "../../core/operations/transfer.js";
import { issueFINISH02, issueMOVE02 } from "../../diagnostics/codes.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { ordered, remaining } from "../obligations/arrival.js";
import { dutyFinish, dutyNothing, dutyPlain, dutyRelease } from "../state/evidence.js";
import { hole, needOf, stateOf } from "../obligations/holdings.js";
import { Misuse } from "../places/journal.js";
import { type ListId, type ListRow, noReleases } from "../places/lists.js";
import type { Holdings, Records } from "../places/records.js";
import { givenBy, returnOf } from "../state/returns.js";
import { empty, present, type State, type StateId, unfinished, unsure, whole } from "../state/state.js";
import { dutyOf, type Subject, type SubjectId } from "../state/subjects.js";
import type { TypeId } from "../../types/rows/type-rows.js";

const anyClass = "A value of a type parameter can have a @finish method, so it is neither dropped nor overwritten. Hand it on with move, or write <T extends Copyable>.";

// The way out of a scope for which the releases are asked.
export class Request {
    readonly scope: ScopeId;
    readonly edge: Edge;
    reports: mut<Reports, reports>;

    constructor(scope: ScopeId, edge: Edge, reports: mut<Reports>) {
        this.scope = scope;
        this.edge = edge;
        this.reports = reports;
    }

    // A release has failed after a return.
    late(records: Records): boolean { return this.edge.way.same(wayReleased) && returnOf(records.body, this.edge.operation) !== null; }

    // A release that has failed gives its own position.
    site(records: Records): Span {
        if (this.normal()) return records.evidence.span(records.scopes.closing(records.body, this.scope));
        const spilled = records.spilled;
        return spilled !== null && this.edge.way.same(wayReleased) ? spilled : records.span(this.edge.operation);
    }

    // The normal end of a scope.
    normal(): boolean { return this.edge.way.same(wayCompleted); }
}

// Work that belongs to the way out. False if it is refused.
export function admitted(records: Records, work: uint32, call: mut<Request>): boolean {
    if (call.reports.spend(work)) return true;
    const site = call.site(records);
    return call.reports.admitWork(chargeFlow, work, site);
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
export function terminal(records: Records, subject: SubjectId): boolean {
    const role = records.body.rows.slots.at(records.subjects.root(subject)).role;
    return is<InputSlot>(role) && role.position === 0 && records.evidence.terminal();
}

// A temporary has no brace, so at the normal end of its scope the finding is where it was filled.
function lossAt(records: Records, subject: SubjectId, call: Request): Loss {
    const slot = records.subjects.root(subject);
    const own = records.returns.of(slot) !== null;
    const filler = own || records.body.rows.slots.at(slot).name !== null ? null : records.scopes.filler(slot);
    const site = call.site(records);
    const filled = filler === null ? site : records.evidence.filled(records.body.rows.operations.at(filler).origin);
    return new Loss(call.normal() ? filled : site, records.source(subject, filled));
}

// `yield* other()` with items that nobody can finish. The item has the finding, and the other sequence would repeat it.
function relays(records: Records, subject: SubjectId, edge: Edge): boolean {
    const at: OperationRow = records.body.rows.operations.at(edge.operation);
    if (!is<Yield | Advance>(at.operation) || !records.evidence.form().waits) return false;
    const sequence = records.subjects.root(subject);
    for (let position: uint32 = 0; position < records.body.rows.operations.count(); position += 1) {
        const row: OperationRow = records.body.rows.operations.at(new Id<OperationRow>(position));
        const operation = row.operation;
        if (is<Advance>(operation) && operation.sequence.same(sequence)) return row.origin.node.same(at.origin.node);
    }
    return false;
}

// If no class says that the value has to be finished, a type parameter is the reason.
function owed(records: mut<Records>, type: TypeId, loss: Loss): void {
    const advice = records.evidence.obliged(type) === null ? anyClass : null;
    records.blame(Misuse.advised(issueFINISH02, loss.site, loss.related, advice));
}

// Somebody had to finish this value before.
function abandoned(records: mut<Records>, subject: SubjectId, call: Request): void {
    if (relays(records, subject, call.edge)) return;
    const loss = lossAt(records, subject, call);
    const type = records.subjects.type(subject);
    owed(records, type, loss);
}

// The release of a slot or a field that can be there.
function single(records: mut<Records>, held: Holdings, subject: SubjectId, call: Request): ListId {
    const need = needOf(records.subjects, held, subject);
    if (need.same(dutyNothing)) return noReleases();
    if (need.same(dutyFinish)) {
        abandoned(records, subject, call);
        return noReleases();
    }
    const missing = unsure(stateOf(records.subjects, held, subject));
    return records.lists.owner(subject, missing);
}

// The fields of an unfinished object in order of declaration, and the state of each one.
class Fields {
    subjects: IdList<Subject>;
    states: IdList<State>;

    constructor() {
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

    missing(position: uint32): boolean { return !whole(this.states.at(position)); }
}

function fieldsOf(records: mut<Records>, held: Holdings, object: SubjectId): Fields {
    let fields = new Fields();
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
        const need = needOf(records.subjects, held, field);
        if (!present(state) || (without !== null && without === position)) continue;
        const known = whole(state) || (without !== null && position < without);
        if (need.same(dutyPlain)) plain.append(records.lists.owner(field, !known));
        if (!need.same(dutyRelease)) continue;
        order.append(field);
        sure.append(known ? 1 : 0);
    }
    const work = order.count() * order.count() + fields.subjects.count();
    if (!admitted(records, work, call)) return null;
    const rest = remaining(records.subjects, held, move(order), move(sure));
    const site = call.site(records);
    const list = ordered(records.subjects, records.lists, move(rest), site, call.reports);
    if (list === null) return null;
    const after = records.lists.join(move(plain));
    return records.lists.append(list, after);
}

// If all fields are there, the object has one owner and its hook runs. Otherwise only its parts are released.
function unfinishedObject(records: mut<Records>, held: Holdings, object: SubjectId, call: mut<Request>): ListId | null {
    const fields = fieldsOf(records, held, object);
    const duty = records.subjects.duty(object);
    const open = fields.unsure();
    const complete = open === 0;
    for (let position: uint32 = 0; position < fields.subjects.count(); position += 1) {
        const field = fields.subjects.at(position);
        // If only this field can be missing, it is there together with the whole object.
        const others = fields.missing(position) ? open - 1 : open;
        if (others === 0 || !present(fields.states.at(position))) continue;
        if (needOf(records.subjects, held, field).same(dutyFinish)) abandoned(records, field, call);
    }
    if (duty.same(dutyFinish) && !fields.some(empty())) abandoned(records, object, call);
    if (complete && duty.same(dutyRelease)) return records.lists.owner(object, false);
    if (!duty.same(dutyRelease) || fields.some(empty())) return parts(records, held, fields, null, call);
    // From the last field that can be missing to the first one.
    let result = records.lists.owner(object, false);
    for (let position = fields.subjects.count(); position > 0; position -= 1) {
        if (!unsure(fields.states.at(position - 1))) continue;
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
    return records.judges ? noReleases() : single(records, held, subject, call);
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
        if (finished || whole(stateOf(records.subjects, held, field))) list.append(owner(records, held, field, call));
        else lost(records, field, call);
    }
    return records.lists.join(move(list));
}

// The caller owns the result.
export function given(records: Records, subject: SubjectId, edge: Edge): boolean {
    const slot = givenBy(records.body, edge);
    return slot !== null && records.subjects.root(subject).same(slot);
}

// What one owner releases that can be there. Null if the work is refused.
export function contribution(records: mut<Records>, held: Holdings, subject: SubjectId, call: mut<Request>): ListId | null {
    if (stateOf(records.subjects, held, subject).same(unfinished())) return unfinishedObject(records, held, subject, call);
    if (terminal(records, subject)) return ending(records, held, subject, call);
    return owner(records, held, subject, call);
}

// A result that waited for a finalizer, and the edge goes on inside the body or carries an error.
export function abandoning(records: mut<Records>, held: Holdings, subject: SubjectId, edge: Edge): ListId {
    const need = needOf(records.subjects, held, subject);
    if (need.same(dutyNothing)) return noReleases();
    if (!need.same(dutyFinish)) return records.lists.owner(subject, true);
    const site = records.span(edge.operation);
    const related = records.source(subject, site);
    const type = records.subjects.type(subject);
    owed(records, type, new Loss(site, related));
    return noReleases();
}

// What a write to a slot or a field releases before it stores. The object has no hole.
export function replaced(records: mut<Records>, held: Holdings, subject: SubjectId, operation: OperationId): ListId {
    const need = needOf(records.subjects, held, subject);
    if (need.same(dutyNothing)) return noReleases();
    const missing = unsure(stateOf(records.subjects, held, subject));
    if (!need.same(dutyFinish)) return records.lists.owner(subject, missing);
    const site = records.span(operation);
    const related = records.source(subject, site);
    const type = records.subjects.type(subject);
    owed(records, type, new Loss(site, related));
    return noReleases();
}

// The same for a part that has no state of its own.
export function replacedPart(records: mut<Records>, row: Write, operation: OperationId): ListId {
    const place = row.place;
    const duty = dutyOf(records.evidence, records.judges, row.view ?? records.body.rows.places.at(place).type);
    if (duty.same(dutyNothing)) return noReleases();
    if (!duty.same(dutyFinish)) return records.lists.part(place, duty.same(dutyPlain));
    const root = records.body.rows.places.at(place).root;
    const site = records.span(operation);
    const related = is<Id<Slot>>(root) ? records.source(records.subjects.slot(root), site) : site;
    const type = records.body.rows.places.at(place).type;
    owed(records, type, new Loss(site, related));
    return noReleases();
}
