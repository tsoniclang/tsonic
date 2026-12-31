import { IdList } from "../../base/identity/list.js";
import { issueBODY02, issueBODY04, issueLOOP03 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { ArrayLiteral, Spread } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { hasElements, type Kind, kindArray, kindList, kindNever, kindSlice } from "../../types/domains/domains.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { readPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { stored } from "./arrays.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, ListSource, type TypedExpression } from "../rows/expressions.js";
import { Destination, term } from "../places/findings.js";
import { shown } from "../inference/interfaces.js";
import { lends } from "../places/pattern-sources.js";
import { Grant } from "../places/transfers.js";

const noElements =
    "Only the elements of an array, a list or a slice can stand after ... here. Add the others in a loop, with add.";
const moveSource = "Write ...move(…) to give the elements away, or add each element with element.clone() in a loop.";

// Whether this element of a literal is `...list`.
export function spreadAt(syntax: Syntax, element: NodeId): boolean {
    return is<Spread>(syntax.production(element));
}

// The value that is written for an element, which is the list in `...list`.
export function elementNode(syntax: Syntax, element: NodeId): NodeId {
    const data = syntax.production(element);
    return is<Spread>(data) ? data.operand.of(element) : element;
}

// Whether the literal has the elements of another list, so that it is a list itself.
export function spreads(syntax: Syntax, node: NodeId, data: ArrayLiteral): boolean {
    for (let i: uint32 = 0; i < data.elements.count; i += 1) {
        if (spreadAt(syntax, syntax.child(node, data.elements.first + i))) {
            return true;
        }
    }
    return false;
}

function oneOf(context: mut<Context>, form: Kind, element: TypeId): TypeId {
    let inputs = new IdList<TypeRow>();
    inputs.append(element);
    return context.headers.editTypes().library(form, inputs);
}

export function listOf(context: mut<Context>, element: TypeId): TypeId {
    return oneOf(context, kindList, element);
}

// The type of the elements that a source has, or null after a finding.
export function sourceElement(context: Context, source: TypedExpression, reports: mut<Reports>): TypeId | null {
    const types = context.headers.types();
    if (is<Faulty>(source.meaning)) {
        return null;
    }
    const kind = types.kind(source.type);
    if (kind.same(kindNever)) {
        return source.type;
    }
    if (hasElements(kind)) {
        return types.argument(source.type, 0);
    }
    const detail = new Advice(issueLOOP03.diagnostic, "Array", term(context, source.type), noElements);
    reports.report(Finding.advised(detail, context.bindings.syntax().span(source.node), null));
    return null;
}

// `[first, ...names]` with a known type of the elements.
export class SpreadList implements ImplicitlyCopyable {
    readonly input: Destination;
    // The type of a place that lends its elements.
    readonly lent: TypeId;
    private readonly result: TypeId;

    private constructor(input: Destination, lent: TypeId, result: TypeId) {
        this.input = input;
        this.lent = lent;
        this.result = result;
    }

    static of(context: mut<Context>, element: TypeId): SpreadList {
        const lent = oneOf(context, kindSlice, element);
        const result = listOf(context, element);
        return new SpreadList(Destination.value(element, null), lent, result);
    }

    // From a place the elements are copied, and from a new value they are taken.
    private source(
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(given);
        const element = sourceElement(context, value, reports);
        if (element === null) {
            return null;
        }
        const kind = context.headers.types().kind(value.type);
        const empty = kind.same(kindNever);
        if (!empty && !element.same(this.input.type)) {
            Destination.value(this.lent, null).reject(context, value.node, value.type, reports);
            return null;
        }
        const lending = !empty && (kind.same(kindSlice) || lends(context, rows, given));
        const list = lending
            ? this.copied(context, rows, given, reports)
            : stored(context, rows, Destination.value(value.type, null), given, reports);
        return list === null ? null : rows.expression(value.node, value.type, new ListSource(list));
    }

    private copied(
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(given);
        const site = context.bindings.syntax().span(value.node);
        const element = this.input.type;
        if (!supportsCopy(context.headers.types(), context.declared(element), implicitCopy, reports, site)) {
            const detail = new Advice(issueBODY04.diagnostic, "Copy", term(context, element), moveSource);
            if (!reports.stopped()) {
                reports.report(Finding.advised(detail, site, null));
            }
            return null;
        }
        const grant = Grant.argument(readPassing, this.lent, null);
        const id = shown(context, rows, grant, given, reports);
        const part: TypedExpression = rows.expressions.at(id);
        return !is<Faulty>(part.meaning) && grant.accepts(context, rows, id, reports) ? id : null;
    }

    // The last value comes first in `given`.
    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const data = context.bindings.syntax().production(node);
        if (!is<ArrayLiteral>(data)) {
            return null;
        }
        const count = given.count();
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(node))) {
            return null;
        }
        let parts = new IdList<TypedExpression>();
        let sound = true;
        for (let i: uint32 = 0; i < count && !reports.stopped(); i += 1) {
            const syntax = context.bindings.syntax();
            const other = spreadAt(syntax, syntax.child(node, data.elements.first + i));
            const value = given.pop();
            const id = other
                ? this.source(context, rows, value, reports)
                : stored(context, rows, this.input, value, reports);
            if (id === null) {
                sound = false;
            } else {
                parts.append(id);
            }
        }
        if (!sound || reports.stopped()) {
            return null;
        }
        const list = rows.list(this.input.type, parts);
        return rows.expression(node, this.result, list);
    }
}

// The list that this place asks for. Nobody can say here how many elements it has, so it is no array with a fixed number.
export function spreadIn(context: mut<Context>, node: NodeId, array: TypeId, reports: mut<Reports>): SpreadList | null {
    const types = context.headers.types();
    const element = types.argument(array, 0);
    if (!types.kind(array).same(kindArray)) {
        return SpreadList.of(context, element);
    }
    const made = listOf(context, element);
    const site = context.bindings.syntax().span(node);
    reports.report(Finding.difference(issueBODY02, site, null, term(context, array), term(context, made)));
    return null;
}
