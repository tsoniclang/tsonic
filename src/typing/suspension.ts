import { issueSUSPEND02 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { Routine } from "../syntax/declaration.js";
import type { FunctionModifier } from "../syntax/modifier.js";
import type { NodeId } from "../syntax/node.js";
import { kindNever, kindTask } from "../types/domains.js";
import { ownedPassing, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { settled } from "./callables.js";
import type { Context } from "./context.js";
import { Awaiting, type ExpressionId, Faulty, type TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { Yielding } from "./statements.js";
import { Grant } from "./transfers.js";
import { shown } from "./interfaces.js";

// The `async` or the `*` of the body that is being checked. An arrow is always ordinary.
export function suspension(context: Context): FunctionModifier | null {
    if (context.arrow !== null) return null;
    const data = context.bindings.syntax().production(context.bindings.definition(context.declaration));
    return is<Routine>(data) ? data.modifiers.suspension : null;
}

// What the sequence consists of, or null if the body cannot yield.
export function elementType(context: Context): TypeId | null {
    const modifier = suspension(context);
    if (modifier === null || !modifier.generator) return null;
    const header = context.headers.at(context.declaration);
    if (!is<CallableHeader>(header)) throw new Error("Missing signature of a generator");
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
        if (modifier === null || modifier.generator) {
            refuse(context, this.node, reports);
            return null;
        }
        const value: TypedExpression = rows.expressions.at(operand);
        if (is<Faulty>(value.meaning)) return null;
        const types = context.headers.types();
        const kind = types.kind(value.type);
        if (kind.same(kindNever)) return operand;
        if (!kind.same(kindTask)) {
            reports.report(Finding.plain(issueSUSPEND02, context.bindings.syntax().span(this.source), modifier.span));
            return null;
        }
        if (!Grant.binding(ownedPassing, value.type).accepts(context, rows, value, reports)) return null;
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
        if (is<Faulty>(value.meaning) || !grant.accepts(context, rows, value, reports)
            || !Destination.value(element, this.annotation).fits(context, value.node, value.type, reports)
            || !settled(context, rows, id, reports)) return null;
        return new Yielding(id, element);
    }
}
