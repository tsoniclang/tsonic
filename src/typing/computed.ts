import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { issueCODE01, issueCODE03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { rowAt } from "../platform/list.js";
import { ClassHeader } from "../signatures/publication.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { kindCallable, kindList, kindString } from "../types/domains.js";
import { RecordFields } from "../types/records.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import { stored } from "./arrays.js";
import type { TypedRows } from "./body.js";
import type { Invocation } from "./calls.js";
import type { Context } from "./context.js";
import { ArrowValue, type ExpressionId, Required, type TypedExpression } from "./expressions.js";
import { Destination, faulty } from "./findings.js";
import { resolve } from "./static.js";
import type { Require } from "./tasks.js";
import { Call } from "../syntax/expression.js";

const wantedForm = "`code` needs the type of the function that it makes, for example `code<(x: int32) => string>(…)`.";
const wantedArgument = "`code` takes one record with the text and the list of types: `{ text, types }`.";
const early = "This is computed while the compiler runs, and no function is made then. Write `code` in a function.";

// The names of the record that `code` takes.
export const textField = "text";
export const typesField = "types";

// `code<F>(…)`: the function type, and the type of the argument.
export class MadeForm implements ImplicitlyCopyable {
    readonly form: TypeId;
    readonly argument: TypeId;

    constructor(form: TypeId, argument: TypeId) {
        this.form = form;
        this.argument = argument;
    }
}

// The one type that stands in the brackets, if it is a type of functions.
function written(context: mut<Context>, callee: NodeId, supplied: NodeId | null, reports: mut<Reports>): TypeId | null {
    const syntax = context.bindings.syntax();
    if (supplied === null || syntax.childCount(supplied) !== 1) return refuse(syntax, supplied ?? callee, wantedForm, reports);
    const site = syntax.child(supplied, 0);
    if (!resolve(context, site, reports)) return null;
    const type = context.headers.typeAt(site);
    if (type !== null && context.headers.types().kind(type).same(kindCallable)) return type;
    return refuse(context.bindings.syntax(), site, wantedForm, reports);
}

function refuse(syntax: Syntax, site: NodeId, reason: string, reports: mut<Reports>): null {
    reports.report(Finding.hinted(issueCODE01, syntax.span(site), null, reason));
    return null;
}

// Null after a finding.
export function madeForm(context: mut<Context>, invocation: Invocation, callee: NodeId, reports: mut<Reports>): MadeForm | null {
    const supplied = invocation.supplied === null ? null : invocation.supplied.of(invocation.call);
    const form = written(context, callee, supplied, reports);
    if (form === null) return null;
    const syntax = context.bindings.syntax();
    if (invocation.count() !== 1) return refuse(syntax, callee, wantedArgument, reports);
    const site = syntax.span(callee);
    const reference = context.headers.at(context.bindings.typeReference());
    if (!is<ClassHeader>(reference)) throw new Error("Expected a class of the language");
    let element = new IdList<TypeRow>();
    element.append(reference.type);
    let types = context.headers.editTypes();
    let fields = new RecordFields();
    fields.append(textField, types.existingPrimitive(kindString));
    fields.append(typesField, types.library(kindList, element));
    const argument = types.record(fields, reports, site);
    return argument === null ? null : new MadeForm(form, argument);
}

// Each `code` from this row on, also in the arrows there. What is computed while the compiler runs cannot have one.
export function refuseMade(syntax: Syntax, rows: TypedRows, first: uint32, reports: mut<Reports>): boolean {
    let clean = true;
    for (let position = first; position < rows.expressions.count(); position += 1) {
        const row = rows.expressions.at(new Id<TypedExpression>(position));
        const meaning = row.meaning;
        if (is<ArrowValue>(meaning)) {
            const inner: borrow<TypedRows> = rowAt(rows.arrows, meaning.body).rows;
            if (!refuseMade(syntax, inner, 0, reports)) clean = false;
        }
        if (!is<Required>(meaning) || !meaning.made) continue;
        const call = syntax.production(row.node);
        reports.report(Finding.hinted(issueCODE03, syntax.span(is<Call>(call) ? call.callee.of(row.node) : row.node), null, early));
        clean = false;
    }
    return clean;
}

// The value of `comptime(…)` or the function of `code<F>(…)`, whose operand is checked.
export function required(context: mut<Context>, rows: mut<TypedRows>, task: Require, operand: ExpressionId, reports: mut<Reports>): ExpressionId {
    const made = task.made;
    if (context.bindings.makes() && !refuseMade(context.bindings.syntax(), rows, task.first, reports)) return faulty(context, rows, task.node);
    if (made === null) {
        const type = rows.expressions.at(operand).type;
        return rows.expression(task.node, type, new Required(task.first, operand, false));
    }
    const argument = stored(context, rows, Destination.value(made.argument, null), operand, reports);
    if (argument === null) return faulty(context, rows, task.node);
    return rows.expression(task.node, made.form, new Required(task.first, argument, true));
}
