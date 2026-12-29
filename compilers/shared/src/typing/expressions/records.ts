import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueCALL06, issuePATTERN01, issueRECORD01, issueRECORD02, issueSIG01 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { FieldValue, type RecordLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindAbsence, kindRecord, kindUnion, kindVoid } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { FieldNames, RecordFields } from "../../types/rows/records.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { stored } from "../collections/arrays.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, RecordPart, type TypedExpression } from "../rows/expressions.js";
import { Destination, faulty } from "../places/findings.js";
import type { Stack } from "./stack.js";
import { Given, type GivenField, givenFields, hasSources, SourcePart } from "../collections/record-parts.js";
import { elementNode, spreadAt } from "../collections/spread.js";
import { Contest, Gathered, Sources } from "./tasks.js";

const onlyNull =
    "null alone does not say the type of the field. Write the type of the object, as in const a: { x: int32 | null } = { x: null };";

function fieldAt(syntax: Syntax, node: NodeId, data: RecordLiteral, position: uint32): NodeId {
    return syntax.child(node, data.fields.first + position);
}

function fieldOf(syntax: Syntax, field: NodeId): FieldValue {
    const data = syntax.production(field);
    if (!is<FieldValue>(data)) {
        throw new Error("Expected a field with its value");
    }
    return data;
}

function nameOf(syntax: Syntax, field: NodeId): string {
    return spelling(syntax, fieldOf(syntax, field).name.of(field));
}

// The names that a literal has, with the place of each one.
class Names {
    names: FieldNames;
    sites: List<NodeId>;

    constructor() {
        this.names = new FieldNames();
        this.sites = createList<NodeId>();
    }

    add(this: mut<Names>, name: string, site: NodeId): void {
        this.names.append(name);
        appendRow(this.sites, site);
    }

    // The place of this name, or null.
    find(name: string): NodeId | null {
        for (let position: uint32 = 0; position < this.names.count(); position += 1) {
            if (this.names.at(position) === name) {
                return rowAt(this.sites, position);
            }
        }
        return null;
    }
}

// The names of the written fields. They are different.
function written(syntax: Syntax, node: NodeId, data: RecordLiteral): Names {
    let result = new Names();
    for (let position: uint32 = 0; position < data.fields.count; position += 1) {
        const field = fieldAt(syntax, node, data, position);
        if (!spreadAt(syntax, field)) {
            result.add(nameOf(syntax, field), fieldOf(syntax, field).name.of(field));
        }
    }
    return move(result);
}

// Whether a field with this name is written after the position.
function writtenAfter(syntax: Syntax, node: NodeId, data: RecordLiteral, position: uint32, name: string): boolean {
    for (let next = position + 1; next < data.fields.count; next += 1) {
        const field = fieldAt(syntax, node, data, next);
        if (!spreadAt(syntax, field) && nameOf(syntax, field) === name) {
            return true;
        }
    }
    return false;
}

// Whether the record type has these names and no others.
function named(types: Types, given: Names, record: TypeId): boolean {
    const count = given.names.count();
    if (types.recordNames(record).count !== count) {
        return false;
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        if (types.fieldPosition(record, given.names.at(position)) === null) {
            return false;
        }
    }
    return true;
}

// Each name that is too much, and each one that is missing.
function differs(context: Context, node: NodeId, names: Names, record: TypeId, reports: mut<Reports>): void {
    const syntax = context.bindings.syntax();
    const types = context.headers.types();
    const count = types.recordNames(record).count;
    let given = new Uint32Vector(count);
    for (let position: uint32 = 0; position < count; position += 1) {
        given.append(0);
    }
    for (let position: uint32 = 0; position < names.names.count(); position += 1) {
        const name = names.names.at(position);
        const place = types.fieldPosition(record, name);
        if (place !== null) {
            given.replace(place, 1);
        } else if (
            !reports.report(Finding.named(issueRECORD01, syntax.span(rowAt(names.sites, position)), name, null))
        ) {
            return;
        }
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        if (given.at(position) !== 0) {
            continue;
        }
        if (!reports.report(Finding.named(issueRECORD01, syntax.span(node), types.fieldName(record, position), null))) {
            return;
        }
    }
}

// A literal in a place that expects a union.
class Literal {
    readonly task: Contest;
    readonly names: Names;

    constructor(task: Contest, names: owned<Names>) {
        this.task = task;
        this.names = move(names);
    }
}

// The members of a union that a literal could be, while each of them is tried.
class Trial {
    members: IdList<TypeRow>;
    next: uint32;
    fitting: IdList<TypeRow>;

    constructor(members: owned<IdList<TypeRow>>) {
        this.members = move(members);
        this.next = 0;
        this.fitting = new IdList<TypeRow>();
    }
}

// Record literals in one expression.
export class RecordSite {
    private trials: List<Trial>;

    constructor() {
        this.trials = createList<Trial>();
    }

    // What the place asks for says which record it is. Several members of a union are tried one after the other.
    visit(
        this: mut<RecordSite>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        stack: mut<Stack>,
        task: Contest,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        const node = task.request.node;
        const expected = task.request.expected;
        if (!reports.admitWork(chargeCandidate, task.data.fields.count, syntax.span(node))) {
            return;
        }
        const several = hasSources(syntax, node, task.data);
        if (expected !== null && types.kind(expected).same(kindRecord)) {
            const names = written(syntax, node, task.data);
            if (several || named(types, names, expected)) {
                gather(context, stack, task, expected);
                return;
            }
            differs(context, node, names, expected, reports);
            stack.results.append(faulty(context, rows, node));
            return;
        }
        if (expected === null || !types.kind(expected).same(kindUnion)) {
            gather(context, stack, task, null);
            return;
        }
        if (several) {
            stack.probe(context, rows, reports);
            stack.push(new Sources(task));
            for (let position = task.data.fields.count; position > 0; position -= 1) {
                const inner = context.bindings.syntax();
                const field = fieldAt(inner, node, task.data, position - 1);
                if (spreadAt(inner, field)) {
                    stack.push(task.request.child(elementNode(inner, field), null));
                }
            }
            return;
        }
        const names = written(syntax, node, task.data);
        this.choose(context, rows, stack, new Literal(task, move(names)), reports);
    }

    // The sources have types, so the names of the literal are known. What was found is found again.
    learn(
        this: mut<RecordSite>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        stack: mut<Stack>,
        task: Contest,
        reports: mut<Reports>,
    ): void {
        const node = task.request.node;
        const data = task.data;
        let values = new IdList<TypedExpression>();
        for (let position: uint32 = 0; position < data.fields.count; position += 1) {
            const syntax = context.bindings.syntax();
            if (spreadAt(syntax, fieldAt(syntax, node, data, position))) {
                values.append(stack.results.pop());
            }
        }
        let names = written(context.bindings.syntax(), node, data);
        let sound = true;
        while (values.count() !== 0) {
            const value: TypedExpression = rows.expressions.at(values.pop());
            const fields = givenFields(context, value, reports);
            if (fields === null) {
                sound = false;
                continue;
            }
            for (let position: uint32 = 0; position < rowCount(fields); position += 1) {
                const name = rowAt(fields, position).name;
                if (name !== null && names.find(name) === null) {
                    names.add(name, value.node);
                }
            }
        }
        const clean = stack.discard(context, rows, reports);
        if (reports.stopped()) {
            return;
        }
        if (clean && sound) {
            this.choose(context, rows, stack, new Literal(task, move(names)), reports);
        } else {
            gather(context, stack, task, null);
        }
    }

    // The members of the expected union that have exactly these names.
    private choose(
        this: mut<RecordSite>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        stack: mut<Stack>,
        literal: Literal,
        reports: mut<Reports>,
    ): void {
        const task = literal.task;
        const node = task.request.node;
        const expected = task.request.expected;
        if (expected === null) {
            return;
        }
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        let members = new IdList<TypeRow>();
        let records = false;
        const count = types.alternativeCount(expected);
        if (!reports.admitWork(chargeCandidate, count, syntax.span(node))) {
            return;
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const member = types.alternative(expected, position);
            if (!types.kind(member).same(kindRecord)) {
                continue;
            }
            records = true;
            if (named(types, literal.names, member)) {
                members.append(member);
            }
        }
        if (members.count() === 1) {
            gather(context, stack, task, members.at(0));
        } else if (members.count() !== 0) {
            const first = members.at(0);
            stack.probe(context, rows, reports);
            appendRow(this.trials, new Trial(move(members)));
            stack.push(task);
            gather(context, stack, task, first);
        } else if (!records) {
            gather(context, stack, task, null);
        } else {
            reports.report(Finding.plain(issueRECORD02, syntax.span(node), null));
            stack.results.append(faulty(context, rows, node));
        }
    }

    // The value for one member is there. Its rows go away, whatever it was.
    judge(
        this: mut<RecordSite>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        stack: mut<Stack>,
        task: Contest,
        reports: mut<Reports>,
    ): void {
        const node = task.request.node;
        const sound = !is<Faulty>(rows.expressions.at(stack.results.pop()).meaning);
        let trial = popRow(this.trials);
        const member = trial.members.at(trial.next);
        if (stack.discard(context, rows, reports) && sound) {
            trial.fitting.append(member);
        }
        trial.next += 1;
        if (trial.next < trial.members.count()) {
            const next = trial.members.at(trial.next);
            stack.probe(context, rows, reports);
            appendRow(this.trials, move(trial));
            stack.push(task);
            gather(context, stack, task, next);
        } else if (trial.fitting.count() === 1) {
            gather(context, stack, task, trial.fitting.at(0));
        } else {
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
        if (spreadAt(syntax, field)) {
            stack.push(task.request.child(elementNode(syntax, field), null));
            continue;
        }
        const place = record === null ? null : types.fieldPosition(record, nameOf(syntax, field));
        const type = record === null || place === null ? null : types.argument(record, place);
        stack.push(task.request.child(fieldOf(syntax, field).value.of(field), type));
    }
}

// The names and types of a literal whose values are there.
class Content {
    private names: Names;
    fields: RecordFields;
    sources: List<Given>;
    sound: boolean;

    constructor() {
        this.names = new Names();
        this.fields = new RecordFields();
        this.sources = createList<Given>();
        this.sound = true;
    }

    private add(
        this: mut<Content>,
        context: Context,
        name: string,
        type: TypeId,
        site: NodeId,
        reports: mut<Reports>,
    ): void {
        const before = this.names.find(name);
        if (before === null) {
            this.names.add(name, site);
            this.fields.append(name, type);
            return;
        }
        const syntax = context.bindings.syntax();
        this.sound = false;
        reports.report(Finding.named(issueRECORD01, syntax.span(site), name, syntax.span(before)));
    }

    // Without a record type the value alone says the type of the field.
    private value(
        this: mut<Content>,
        context: Context,
        task: Gathered,
        field: NodeId,
        value: TypedExpression,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        const kind = context.headers.types().kind(value.type);
        const site = syntax.span(value.node);
        if (is<Faulty>(value.meaning)) {
            this.sound = false;
        } else if (task.record === null && (kind.same(kindVoid) || kind.same(kindAbsence))) {
            reports.report(
                kind.same(kindVoid)
                    ? Finding.plain(issueSIG01, site, null)
                    : Finding.hinted(issueCALL06, site, null, onlyNull),
            );
            this.sound = false;
        }
        const name = nameOf(syntax, field);
        const place = fieldOf(syntax, field).name.of(field);
        this.add(context, name, value.type, place, reports);
    }

    private source(
        this: mut<Content>,
        context: mut<Context>,
        task: Gathered,
        position: uint32,
        value: TypedExpression,
        reports: mut<Reports>,
    ): void {
        const fields = givenFields(context, value, reports);
        if (fields === null) {
            this.sound = false;
            return;
        }
        let replaced = createList<boolean>();
        for (let at: uint32 = 0; at < rowCount(fields); at += 1) {
            const field: GivenField = rowAt(fields, at);
            const name = field.name;
            const other =
                name !== null && writtenAfter(context.bindings.syntax(), task.node, task.data, position, name);
            appendRow(replaced, other);
            if (name !== null && !other) {
                this.add(context, name, field.type, value.node, reports);
            }
        }
        appendRow(this.sources, new Given(move(fields), move(replaced)));
    }

    private collect(
        this: mut<Content>,
        context: mut<Context>,
        rows: TypedRows,
        task: Gathered,
        values: IdList<TypedExpression>,
        reports: mut<Reports>,
    ): void {
        for (let position: uint32 = 0; position < values.count() && !reports.stopped(); position += 1) {
            const syntax = context.bindings.syntax();
            const field = fieldAt(syntax, task.node, task.data, position);
            const value: TypedExpression = rows.expressions.at(values.at(position));
            if (spreadAt(syntax, field)) {
                this.source(context, task, position, value, reports);
            } else {
                this.value(context, task, field, value, reports);
            }
        }
    }

    // The type of the literal. Without a source the names have been compared before.
    type(
        this: mut<Content>,
        context: mut<Context>,
        rows: TypedRows,
        task: Gathered,
        values: IdList<TypedExpression>,
        reports: mut<Reports>,
    ): TypeId | null {
        const record = task.record;
        if (record !== null && !hasSources(context.bindings.syntax(), task.node, task.data)) {
            return record;
        }
        this.collect(context, rows, task, values, reports);
        return this.record(context, task, reports);
    }

    // The record type, or null after a finding.
    private record(context: mut<Context>, task: Gathered, reports: mut<Reports>): TypeId | null {
        if (!this.sound || reports.stopped()) {
            return null;
        }
        const expected = task.record;
        const site = context.bindings.syntax().span(task.node);
        if (expected === null && this.names.names.count() === 0) {
            const syntax = context.bindings.syntax();
            const spread = fieldAt(syntax, task.node, task.data, 0);
            reports.report(
                Finding.difference(
                    issuePATTERN01,
                    syntax.span(spread),
                    null,
                    "At least one public field",
                    "No public fields",
                ),
            );
            return null;
        }
        if (expected === null) {
            return context.headers.editTypes().record(this.fields, reports, site);
        }
        if (named(context.headers.types(), this.names, expected)) {
            return expected;
        }
        differs(context, task.node, this.names, expected, reports);
        return null;
    }
}

// All values are there, in the order of the source.
export function gathered(
    context: mut<Context>,
    rows: mut<TypedRows>,
    task: Gathered,
    values: IdList<TypedExpression>,
    reports: mut<Reports>,
): ExpressionId {
    let content = new Content();
    const record = content.type(context, rows, task, values, reports);
    if (record === null) {
        return faulty(context, rows, task.node);
    }
    let parts = createList<RecordPart>();
    let source: uint32 = 0;
    for (let position: uint32 = 0; position < values.count() && !reports.stopped(); position += 1) {
        const syntax = context.bindings.syntax();
        const field = fieldAt(syntax, task.node, task.data, position);
        if (spreadAt(syntax, field)) {
            let made = new SourcePart(values.at(position), record);
            const part = made.finish(context, rows, rowAt(content.sources, source), reports);
            source += 1;
            if (part !== null) {
                appendRow(parts, part);
            }
            continue;
        }
        const types = context.headers.types();
        const place = types.fieldPosition(record, nameOf(syntax, field));
        if (place === null) {
            throw new Error("The record has no such field");
        }
        const type = types.argument(record, place);
        const access = types.fieldAccess(record, place);
        const id = stored(context, rows, Destination.field(type, access), values.at(position), reports);
        if (id !== null) {
            appendRow(parts, new RecordPart(id, place, type, access));
        }
    }
    if (rowCount(parts) !== values.count()) {
        return faulty(context, rows, task.node);
    }
    const literal = rows.record(parts);
    return rows.expression(task.node, record, literal);
}
