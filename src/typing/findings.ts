import { issueBODY02, issueBODY03, issueCALL03 } from "../diagnostics/codes.js";
import { Advice, type Code, Difference, type Expected } from "../diagnostics/detail.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import { kindAbsence, kindNever } from "../types/domains.js";
import { includes } from "../types/patterns.js";
import { accepts } from "../types/relations.js";
import { typeName } from "../types/type-names.js";
import type { TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, type TypedExpression } from "./expressions.js";
import { returnPlaces } from "./return-places.js";

const absent = "The value can be null. Test it with === null first, or say with ?? what counts instead.";

export function faulty(context: Context, rows: mut<TypedRows>, node: NodeId): ExpressionId {
    return rows.expression(node, context.headers.types().existingPrimitive(kindNever), new Faulty());
}

export function invalidOperand(context: Context, operand: TypedExpression, expected: Expected, related: NodeId | null,
    reports: mut<Reports>): null {
    const finding = operandMismatch(context, operand.node, operand.type, expected, related);
    reports.report(move(finding));
    return null;
}

export function operandMismatch(context: Context, site: NodeId, type: TypeId, expected: Expected, related: NodeId | null): Finding {
    const syntax = context.bindings.syntax();
    const types = context.headers.types();
    const kind = types.kind(type);
    const origin = related === null ? null : syntax.span(related);
    const actual = typeName(kind);
    if (!includes(types, type, types.existingPrimitive(kindAbsence))) {
        return Finding.difference(issueBODY03, syntax.span(site), origin, expected, actual);
    }
    return Finding.advised(new Advice(issueBODY03.diagnostic, expected, actual, absent), syntax.span(site), origin);
}

export class Destination implements ImplicitlyCopyable {
    readonly type: TypeId;
    private readonly related: NodeId | null;
    private readonly code: Code<Difference>;

    private constructor(type: TypeId, related: NodeId | null, code: Code<Difference>) {
        this.type = type;
        this.related = related;
        this.code = code;
    }

    static value(type: TypeId, related: NodeId | null): Destination {
        return new Destination(type, related, issueBODY02);
    }

    static parameter(type: TypeId, site: NodeId): Destination {
        return new Destination(type, site, issueCALL03);
    }

    // The parameter of a built-in operation has no place in a source.
    static builtIn(type: TypeId): Destination {
        return new Destination(type, null, issueCALL03);
    }

    rejectLiteral(context: Context, node: NodeId, floating: boolean, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const other = this.related;
        const origin = other === null ? null : syntax.span(other);
        const expected = typeName(context.headers.types().kind(this.type));
        reports.report(Finding.difference(this.code, syntax.span(node), origin, expected, floating ? "Float" : "Integer"));
    }

    fits(context: mut<Context>, rows: TypedRows, node: NodeId, value: TypedExpression, reports: mut<Reports>): boolean {
        const site = context.bindings.syntax().span(node);
        if (accepts(context.headers.types(), this.type, value.type, reports, site)) return true;
        if (reports.stopped()) return false;
        let places = returnPlaces(context, rows, value, this.type, reports);
        if (reports.stopped()) return false;
        if (rowCount(places) === 0) {
            this.reject(context, node, value.type, reports);
            return false;
        }
        const related = this.related;
        const first = related === null ? rowAt(places, 0) : context.bindings.syntax().span(related);
        let rest = createList<Span>();
        for (let position: uint32 = related === null ? 1 : 0; position < rowCount(places); position += 1) appendRow(rest, rowAt(places, position));
        const types = context.headers.types();
        const detail = new Difference(this.code.diagnostic, typeName(types.kind(this.type)), typeName(types.kind(value.type)));
        reports.report(Finding.compared(detail, site, first, move(rest)));
        return false;
    }

    reject(context: Context, node: NodeId, type: TypeId, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        const related = this.related;
        const origin = related === null ? null : syntax.span(related);
        reports.report(Finding.difference(this.code, syntax.span(node), origin, typeName(types.kind(this.type)),
            typeName(types.kind(type))));
    }
}
