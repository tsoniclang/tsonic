import { issueBODY02, issueBODY04, issuePATTERN01 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { RecordLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindNever, kindNominal, kindRecord } from "../../types/domains/domains.js";
import { accepts, implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { stored } from "./arrays.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { SourceField } from "../rows/field-rows.js";
import { type ExpressionId, Faulty, RecordPart, RecordSource, type TypedExpression } from "../rows/expressions.js";
import { Destination, term } from "../places/findings.js";
import { fieldCount, fieldType, lends, publicName, separable } from "../places/pattern-sources.js";
import { uncertain } from "../branches/releases.js";
import { spreadAt } from "./spread.js";
import { Grant } from "../places/transfers.js";

// A field that `...` gives. A private one has no name.
export class GivenField implements ImplicitlyCopyable {
    readonly name: string | null;
    readonly type: TypeId;

    constructor(name: owned<string | null>, type: TypeId) {
        this.name = name;
        this.type = type;
    }
}

// Whether the literal has the fields of another value.
export function hasSources(syntax: Syntax, node: NodeId, data: RecordLiteral): boolean {
    for (let position: uint32 = 0; position < data.fields.count; position += 1) {
        if (spreadAt(syntax, syntax.child(node, data.fields.first + position))) {
            return true;
        }
    }
    return false;
}

// All fields of the source, in the order of its type. Null after a finding.
export function givenFields(
    context: mut<Context>,
    source: TypedExpression,
    reports: mut<Reports>,
): List<GivenField> | null {
    const site = context.bindings.syntax().span(source.node);
    if (is<Faulty>(source.meaning)) {
        return null;
    }
    const kind = context.headers.types().kind(source.type);
    let fields = createList<GivenField>();
    if (kind.same(kindNever)) {
        return move(fields);
    }
    if (!kind.same(kindRecord) && !kind.same(kindNominal)) {
        reports.report(Finding.difference(issuePATTERN01, site, null, "Record", term(context, source.type)));
        return null;
    }
    const count = fieldCount(context, source.type);
    if (!reports.admitWork(chargePublication, count, site)) {
        return null;
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const type = fieldType(context, source.type, position, source.node, reports);
        if (type === null) {
            return null;
        }
        appendRow(fields, new GivenField(publicName(context, source.type, position), type));
    }
    return move(fields);
}

function ownerNeeded(name: string): string {
    let text = createText();
    appendText(text, "The field ");
    appendText(text, name);
    appendText(
        text,
        " is not copied by itself. Write ...move(…) to take the value apart, or give the field its own value after the ... here.",
    );
    return finishText(text);
}

// The fields that a source gives, and for each one whether the literal has it from somewhere else.
export class Given {
    readonly fields: List<GivenField>;
    readonly replaced: List<boolean>;

    constructor(fields: owned<List<GivenField>>, replaced: owned<List<boolean>>) {
        this.fields = move(fields);
        this.replaced = move(replaced);
    }
}

// The part of a record literal that `...` gives.
export class SourcePart {
    private readonly source: ExpressionId;
    private readonly record: TypeId;
    private rows: List<SourceField>;
    private leaves: boolean;

    constructor(source: ExpressionId, record: TypeId) {
        this.source = source;
        this.record = record;
        this.rows = createList<SourceField>();
        this.leaves = false;
    }

    // Whether the field fits its place in the record.
    private take(
        this: mut<SourcePart>,
        context: mut<Context>,
        field: GivenField,
        lent: boolean,
        node: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const types = context.headers.types();
        const site = context.bindings.syntax().span(node);
        const name = field.name;
        const place = name === null ? null : types.fieldPosition(this.record, name);
        if (name === null || place === null) {
            return false;
        }
        const to = types.argument(this.record, place);
        if (!accepts(types, to, field.type, reports, site)) {
            if (!reports.stopped()) {
                reports.report(
                    Finding.difference(issueBODY02, site, null, term(context, to), term(context, field.type)),
                );
            }
            return false;
        }
        if (lent && !supportsCopy(types, context.declared(field.type), implicitCopy, reports, site)) {
            const detail = new Advice(issueBODY04.diagnostic, "Copy", term(context, field.type), ownerNeeded(name));
            if (!reports.stopped()) {
                reports.report(Finding.advised(detail, site, null));
            }
            return false;
        }
        appendRow(this.rows, new SourceField(field.type, place, to));
        return true;
    }

    // The source as the literal needs it. From a place the fields are copied, and a new value is taken apart.
    private value(
        context: mut<Context>,
        rows: mut<TypedRows>,
        lent: boolean,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const row: TypedExpression = rows.expressions.at(this.source);
        if (!lent) {
            const never = context.headers.types().kind(row.type).same(kindNever);
            if (!never && !separable(context, row.type, row.node, reports)) {
                return null;
            }
            return stored(context, rows, Destination.value(row.type, null), this.source, reports);
        }
        return Grant.argument(readPassing, row.type, null).accepts(context, rows, this.source, reports)
            ? this.source
            : null;
    }

    finish(
        this: mut<SourcePart>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        reports: mut<Reports>,
    ): RecordPart | null {
        const lent = lends(context, rows, this.source);
        const row: TypedExpression = rows.expressions.at(this.source);
        const value = this.value(context, rows, lent, reports);
        let sound = value !== null;
        for (let position: uint32 = 0; position < rowCount(given.fields) && !reports.stopped(); position += 1) {
            const field: GivenField = rowAt(given.fields, position);
            if (field.name !== null && !rowAt(given.replaced, position)) {
                if (!this.take(context, field, lent, row.node, reports)) {
                    sound = false;
                }
                continue;
            }
            appendRow(this.rows, new SourceField(field.type, null, field.type));
            if (!lent && uncertain(context, field.type)) {
                this.leaves = true;
            }
        }
        if (value === null || !sound || reports.stopped()) {
            return null;
        }
        const first = rows.sourceFields(this.rows);
        const source = new RecordSource(value, lent, first, rowCount(this.rows), this.leaves);
        const id = rows.expression(row.node, row.type, source);
        return new RecordPart(id, null, row.type, ownedPassing);
    }
}
