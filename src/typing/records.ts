import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { issueCALL06, issueRECORD01, issueRECORD02, issueSIG01 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { spelling } from "../names/declaration.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../platform/list.js";
import { FieldValue, type RecordLiteral } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { kindAbsence, kindRecord, kindUnion, kindVoid } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { RecordFields } from "../types/records.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import { stored } from "./arrays.js";
import { Probe } from "./attempt.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, RecordPart, type TypedExpression } from "./expressions.js";
import { Destination, faulty } from "./findings.js";
import type { Stack } from "./stack.js";
import { Contest, Gathered } from "./tasks.js";

const onlyNull = "null alone does not say the type of the field. Write the type of the object, as in const a: { x: int32 | null } = { x: null };";

function fieldAt(syntax: Syntax, node: NodeId, data: RecordLiteral, position: uint32): NodeId {
    return syntax.child(node, data.fields.first + position);
}

function fieldOf(syntax: Syntax, field: NodeId): FieldValue {
    const data = syntax.production(field);
    if (!is<FieldValue>(data)) throw new Error("Expected a field with its value");
    return data;
}

function nameOf(syntax: Syntax, field: NodeId): string { return spelling(syntax, fieldOf(syntax, field).name.of(field)); }

// Whether the record type has the names of the literal and no others. The names of a literal are different.
function named(syntax: Syntax, types: Types, node: NodeId, data: RecordLiteral, record: TypeId): boolean {
    if (types.recordNames(record).count !== data.fields.count) return false;
    for (let position: uint32 = 0; position < data.fields.count; position += 1) {
        const name = nameOf(syntax, fieldAt(syntax, node, data, position));
        if (types.fieldPosition(record, name) === null) return false;
    }
    return true;
}

// Each name that is too much, and each one that is missing.
function differs(context: Context, node: NodeId, data: RecordLiteral, record: TypeId, reports: mut<Reports>): void {
    const syntax = context.bindings.syntax();
    const types = context.headers.types();
    const count = types.recordNames(record).count;
    let given = new Uint32Vector(count);
    for (let position: uint32 = 0; position < count; position += 1) given.append(0);
    for (let position: uint32 = 0; position < data.fields.count; position += 1) {
        const field = fieldAt(syntax, node, data, position);
        const name = nameOf(syntax, field);
        const place = types.fieldPosition(record, name);
        if (place !== null) given.replace(place, 1);
        else if (!reports.report(Finding.named(issueRECORD01, syntax.span(fieldOf(syntax, field).name.of(field)), name, null))) return;
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        if (given.at(position) !== 0) continue;
        if (!reports.report(Finding.named(issueRECORD01, syntax.span(node), types.fieldName(record, position), null))) return;
    }
}

// The members of a union that a literal could be, while each of them is tried.
class Trial {
    members: IdList<TypeRow>;
    next: uint32;
    fitting: IdList<TypeRow>;
    probe: Probe;

    constructor(members: owned<IdList<TypeRow>>, probe: owned<Probe>) {
        this.members = move(members);
        this.next = 0;
        this.fitting = new IdList<TypeRow>();
        this.probe = move(probe);
    }
}

// Record literals in one expression.
export class RecordSite {
    private trials: List<Trial>;

    constructor() { this.trials = createList<Trial>(); }

    // What the place asks for says which record it is. Several members of a union are tried one after the other.
    visit(this: mut<RecordSite>, context: mut<Context>, rows: mut<TypedRows>, stack: mut<Stack>, task: Contest, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        const node = task.request.node;
        const expected = task.request.expected;
        if (!reports.admitWork(chargeCandidate, task.data.fields.count, syntax.span(node))) return;
        if (expected !== null && types.kind(expected).same(kindRecord)) {
            if (named(syntax, types, node, task.data, expected)) {
                gather(context, stack, task, expected);
                return;
            }
            differs(context, node, task.data, expected, reports);
            stack.results.append(faulty(context, rows, node));
            return;
        }
        if (expected === null || !types.kind(expected).same(kindUnion)) {
            gather(context, stack, task, null);
            return;
        }
        let members = new IdList<TypeRow>();
        let records = false;
        const count = types.alternativeCount(expected);
        if (!reports.admitWork(chargeCandidate, count, syntax.span(node))) return;
        for (let position: uint32 = 0; position < count; position += 1) {
            const member = types.alternative(expected, position);
            if (!types.kind(member).same(kindRecord)) continue;
            records = true;
            if (named(syntax, types, node, task.data, member)) members.append(member);
        }
        if (members.count() === 1) gather(context, stack, task, members.at(0));
        else if (members.count() !== 0) {
            const first = members.at(0);
            const probe = new Probe(context, rows, stack.checks, reports);
            appendRow(this.trials, new Trial(move(members), move(probe)));
            stack.push(task);
            gather(context, stack, task, first);
        } else if (!records) gather(context, stack, task, null);
        else {
            reports.report(Finding.plain(issueRECORD02, syntax.span(node), null));
            stack.results.append(faulty(context, rows, node));
        }
    }

    // The value for one member is there. Its rows go away, whatever it was.
    judge(this: mut<RecordSite>, context: mut<Context>, rows: mut<TypedRows>, stack: mut<Stack>, task: Contest, reports: mut<Reports>): void {
        const node = task.request.node;
        const sound = !is<Faulty>(rows.expressions.at(stack.results.pop()).meaning);
        let trial = popRow(this.trials);
        const member = trial.members.at(trial.next);
        stack.checks = trial.probe.checks;
        if (trial.probe.discard(context, rows, reports) && sound) trial.fitting.append(member);
        trial.next += 1;
        if (trial.next < trial.members.count()) {
            const next = trial.members.at(trial.next);
            const probe = new Probe(context, rows, stack.checks, reports);
            trial.probe = move(probe);
            appendRow(this.trials, move(trial));
            stack.push(task);
            gather(context, stack, task, next);
        } else if (trial.fitting.count() === 1) gather(context, stack, task, trial.fitting.at(0));
        else {
            reports.report(Finding.plain(issueRECORD02, context.bindings.syntax().span(node), null));
            stack.results.append(faulty(context, rows, node));
        }
    }
}

// Asks for the values in the order of the source. Without a record type each value is typed alone.
function gather(context: Context, stack: mut<Stack>, task: Contest, record: TypeId | null): void {
    const syntax = context.bindings.syntax();
    const types = context.headers.types();
    const node = task.request.node;
    stack.push(new Gathered(node, task.data, record));
    for (let position = task.data.fields.count; position > 0; position -= 1) {
        const field = fieldAt(syntax, node, task.data, position - 1);
        const place = record === null ? null : types.fieldPosition(record, nameOf(syntax, field));
        const type = record === null || place === null ? null : types.argument(record, place);
        stack.push(task.request.child(fieldOf(syntax, field).value.of(field), type));
    }
}

// The type of a literal whose place asks for no record. Null after a finding.
function formed(context: mut<Context>, rows: TypedRows, task: Gathered, values: IdList<TypedExpression>, reports: mut<Reports>): TypeId | null {
    const syntax = context.bindings.syntax();
    let fields = new RecordFields();
    let ok = true;
    for (let position: uint32 = 0; position < values.count(); position += 1) {
        const value = rows.expressions.at(values.at(position));
        const kind = context.headers.types().kind(value.type);
        const site = syntax.span(value.node);
        if (is<Faulty>(value.meaning)) ok = false;
        else if (kind.same(kindVoid) || kind.same(kindAbsence)) {
            reports.report(kind.same(kindVoid) ? Finding.plain(issueSIG01, site, null) : Finding.hinted(issueCALL06, site, null, onlyNull));
            ok = false;
        }
        fields.append(nameOf(syntax, fieldAt(syntax, task.node, task.data, position)), value.type);
    }
    return ok && !reports.stopped() ? context.headers.editTypes().record(fields, reports, syntax.span(task.node)) : null;
}

// All values are there, in the order of the source.
export function gathered(context: mut<Context>, rows: mut<TypedRows>, task: Gathered, values: IdList<TypedExpression>,
    reports: mut<Reports>): ExpressionId {
    const record = task.record ?? formed(context, rows, task, values, reports);
    if (record === null) return faulty(context, rows, task.node);
    let parts = createList<RecordPart>();
    for (let position: uint32 = 0; position < values.count() && !reports.stopped(); position += 1) {
        const syntax = context.bindings.syntax();
        const name = nameOf(syntax, fieldAt(syntax, task.node, task.data, position));
        const types = context.headers.types();
        const place = types.fieldPosition(record, name);
        if (place === null) throw new Error("The record has no such field");
        const type = types.argument(record, place);
        const id = stored(context, rows, Destination.value(type, null), values.at(position), reports);
        if (id !== null) appendRow(parts, new RecordPart(id, place, type));
    }
    if (rowCount(parts) !== values.count()) return faulty(context, rows, task.node);
    const literal = rows.record(parts);
    return rows.expression(task.node, record, literal);
}
