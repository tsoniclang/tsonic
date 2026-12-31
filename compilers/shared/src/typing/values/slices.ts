import { IdList } from "../../base/identity/list.js";
import { issueINDEX01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { move, is, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindArray, kindList, kindSlice } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { builtHalves, builtHalvesToChange, builtPart, builtPartToChange } from "../../types/builtins/operations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, ResourceCall, type TypedExpression } from "../rows/expressions.js";
import { faulty } from "../places/findings.js";
import { Grant, writableInput } from "../places/transfers.js";

// Whether `to` is a slice of the elements that an array or a list of the type `from` has.
export function covers(types: Types, to: TypeId, from: TypeId): boolean {
    const kind = types.kind(from);
    return (
        types.kind(to).same(kindSlice) &&
        (kind.same(kindArray) || kind.same(kindList)) &&
        types.argument(to, 0).same(types.argument(from, 0))
    );
}

// The value from which the written parts are taken. The last part comes first in `parts`.
function sourceOf(rows: TypedRows, id: ExpressionId, parts: mut<IdList<TypedExpression>>): ExpressionId {
    let at = id;
    while (true) {
        const part = rows.expressions.at(at).meaning;
        if (!is<ResourceCall>(part) || !(part.operation.same(builtPart) || part.operation.same(builtHalves))) {
            return at;
        }
        parts.append(at);
        at = rows.argument(part.first, 0);
    }
}

// Before ranking, inspect the place that viewed would ask to change. Do not make the loan.
export function writableArgument(context: Context, rows: TypedRows, id: ExpressionId, to: TypeId): boolean {
    const value = rows.expressions.at(id);
    const types = context.headers.types();
    if (types.kind(to).same(kindSlice) && (value.type.same(to) || covers(types, to, value.type))) {
        let parts = new IdList<TypedExpression>();
        const source = rows.expressions.at(sourceOf(rows, id, parts));
        return writableInput(context, rows, source, source.type);
    }
    return writableInput(context, rows, value, to);
}

// The same part or the same halves of another source, as something that can change.
function changing(rows: mut<TypedRows>, id: ExpressionId, part: ResourceCall, source: ExpressionId): ExpressionId {
    const row: TypedExpression = rows.expressions.at(id);
    let inputs = new IdList<TypedExpression>();
    inputs.append(source);
    for (let position: uint32 = 1; position < part.count; position += 1) {
        inputs.append(rows.argument(part.first, position));
    }
    const operation = part.operation.same(builtHalves) ? builtHalvesToChange : builtPartToChange;
    const call = rows.resource(operation, part.type, inputs, part.input);
    return rows.expression(row.node, row.type, move(call));
}

// The value as a place holds it that asks for a slice. Every other place gets it as it is.
export function viewed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    const to = grant.type;
    const types = context.headers.types();
    const value: TypedExpression = rows.expressions.at(id);
    if (grant.mode.owned() || !types.kind(to).same(kindSlice) || is<Faulty>(value.meaning)) {
        return id;
    }
    const whole = covers(types, to, value.type);
    if (!whole && !value.type.same(to)) {
        return id;
    }
    let result = id;
    if (grant.mode.mutable()) {
        let parts = new IdList<TypedExpression>();
        const source = sourceOf(rows, id, parts);
        if (!whole && parts.count() === 0) {
            return id;
        }
        const row: TypedExpression = rows.expressions.at(source);
        if (!Grant.argument(grant.mode, row.type, null).accepts(context, rows, source, reports)) {
            return faulty(context, rows, value.node);
        }
        const site = context.bindings.syntax().span(value.node);
        context.flow.exclusive(context.headers.types(), rows, source, site, reports);
        result = source;
        while (parts.count() !== 0) {
            const next = parts.pop();
            const part = rows.expressions.at(next).meaning;
            if (is<ResourceCall>(part)) {
                result = changing(rows, next, part, result);
            }
        }
    }
    const failing = rows.fails(id);
    if (!whole) {
        if (failing) {
            rows.fail(result);
        }
        return result;
    }
    let inputs = new IdList<TypedExpression>();
    inputs.append(result);
    const call = rows.resource(grant.mode.mutable() ? builtPartToChange : builtPart, value.type, inputs, null);
    const view = rows.expression(value.node, to, move(call));
    if (failing) {
        rows.fail(view);
    }
    return view;
}

// Whether the known ends of a part are inside of an array with a known size. `inputs` starts with the source.
export function inside(
    context: Context,
    rows: TypedRows,
    node: NodeId,
    inputs: IdList<TypedExpression>,
    reports: mut<Reports>,
): boolean {
    const types = context.headers.types();
    const source: TypedExpression = rows.expressions.at(inputs.at(0));
    if (!types.kind(source.type).same(kindArray)) {
        return true;
    }
    const size = types.size(types.extent(source.type));
    if (size === null) {
        return true;
    }
    const syntax = context.bindings.syntax();
    for (let position: uint32 = 1; position < inputs.count(); position += 1) {
        const id = inputs.at(position);
        const value = rows.known.constant(rows.expressions, id);
        if (!is<Scalar>(value) || value.bits.word3 <= size) {
            continue;
        }
        const site: TypedExpression = rows.expressions.at(id);
        reports.report(
            Finding.difference(issueINDEX01, syntax.span(site.node), syntax.span(node), size, value.bits.word3),
        );
        return false;
    }
    return true;
}
