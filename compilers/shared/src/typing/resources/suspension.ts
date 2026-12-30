import { Id } from "../../base/identity/id.js";
import { issueSUSPEND02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import { suspensionOf } from "../../syntax/nodes/production.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindNever, kindTask } from "../../types/domains/domains.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { Awaiting, type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import type { Local, Locals } from "../rows/locals.js";
import { Yielding } from "../rows/statements.js";
import { Grant } from "../places/transfers.js";
import { shown } from "../inference/interfaces.js";

// The marks of the body that is being checked.
export function suspension(context: Context): FunctionModifier | null {
    const node = context.arrow ?? context.bindings.definition(context.declaration);
    return suspensionOf(context.bindings.syntax().production(node));
}

// An async function copies the inputs whose declared types are copied implicitly, so it can use them after an `await`.
export function ownInputs(context: Context, locals: mut<Locals>, site: Span, reports: mut<Reports>): void {
    const first = locals.first();
    for (let position = first; position < locals.parameterCount(); position += 1) {
        const id = new Id<Local>(position);
        const input = locals.at(id);
        if (!input.content.read() || locals.isOmitted(id)) {
            continue;
        }
        if (supportsCopy(context.headers.types(), context.declared(input.type), implicitCopy, reports, site)) {
            locals.keep(id);
        }
    }
}

// What the sequence consists of, or null if the body cannot yield.
export function elementType(context: Context): TypeId | null {
    const modifier = suspension(context);
    if (modifier === null || !modifier.yields()) {
        return null;
    }
    const header = context.headers.at(context.declaration);
    if (!is<CallableHeader>(header)) {
        throw new Error("Missing signature of a generator");
    }
    const types = context.headers.types();
    return types.argument(types.resultType(header.signature), 0);
}

export function refuse(context: Context, site: NodeId, reports: mut<Reports>): void {
    const syntax = context.bindings.syntax();
    const around = context.arrow ?? context.bindings.definition(context.declaration);
    reports.report(Finding.plain(issueSUSPEND02, syntax.span(site), syntax.span(around)));
}

export class AwaitSite implements ImplicitlyCopyable {
    private readonly node: NodeId;
    // The operand with its parentheses.
    private readonly source: NodeId;

    constructor(node: NodeId, source: NodeId) {
        this.node = node;
        this.source = source;
    }

    // Null if there is no result to wait for.
    take(context: Context, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const modifier = suspension(context);
        const word = modifier === null ? null : modifier.word;
        if (word === null) {
            refuse(context, this.node, reports);
            return null;
        }
        const value: TypedExpression = rows.expressions.at(operand);
        if (is<Faulty>(value.meaning)) {
            return null;
        }
        const types = context.headers.types();
        const kind = types.kind(value.type);
        if (kind.same(kindNever)) {
            return operand;
        }
        if (!kind.same(kindTask)) {
            reports.report(Finding.plain(issueSUSPEND02, context.bindings.syntax().span(this.source), word));
            return null;
        }
        if (!Grant.binding(ownedPassing, value.type).accepts(context, rows, operand, reports)) {
            return null;
        }
        const result = types.argument(value.type, 0);
        return rows.expression(this.node, result, new Awaiting(operand));
    }
}

export class YieldSite implements ImplicitlyCopyable {
    readonly node: NodeId;
    // The written type of the sequence.
    private readonly annotation: NodeId;
    private readonly element: TypeId | null;

    constructor(node: NodeId, annotation: NodeId, element: TypeId | null) {
        this.node = node;
        this.annotation = annotation;
        this.element = element;
    }

    give(context: mut<Context>, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): Yielding | null {
        const element = this.element;
        if (element === null) {
            refuse(context, this.node, reports);
            return null;
        }
        const grant = Grant.binding(ownedPassing, element);
        const id = shown(context, rows, grant, operand, reports);
        const value: TypedExpression = rows.expressions.at(id);
        if (
            is<Faulty>(value.meaning) ||
            !grant.accepts(context, rows, id, reports) ||
            !Destination.value(element, this.annotation).fits(context, rows, value.node, value, reports) ||
            !settled(context, rows, id, reports)
        ) {
            return null;
        }
        return new Yielding(id, element);
    }
}
