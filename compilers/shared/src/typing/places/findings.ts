import { issueBODY02, issueBODY03, issueCALL03 } from "../../diagnostics/codes.js";
import { Advice, type Code, Difference, type Expected, Term } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { declaredText } from "../../signatures/relations/declared-text.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { hasElements, kindAbsence, kindNever, kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { includes } from "../../types/relations/patterns.js";
import { accepts } from "../../types/relations/relations.js";
import { typeName } from "../../types/rows/type-names.js";
import { ownedPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import { returnPlaces } from "./return-places.js";

export const absent = "The value can be null. Test it with === null first, or say with ?? what counts instead.";

const spreads = "The input takes the values one by one. Write ... before an array, as in sum(...list).";

// A type in a finding.
export function term(context: Context, type: TypeId): Term {
    return new Term(
        typeName(context.headers.types().kind(type)),
        declaredText(context.bindings, context.headers, type),
    );
}

export function faulty(context: Context, rows: mut<TypedRows>, node: NodeId): ExpressionId {
    return rows.expression(node, context.headers.types().existingPrimitive(kindNever), new Faulty());
}

export function invalidOperand(
    context: Context,
    operand: TypedExpression,
    expected: Expected,
    related: NodeId | null,
    reports: mut<Reports>,
): null {
    const finding = operandMismatch(context, operand.node, operand.type, expected, related);
    reports.report(move(finding));
    return null;
}

// A union with `null`. The value `null` itself needs no test.
function maybeAbsent(types: Types, type: TypeId): boolean {
    return types.kind(type).same(kindUnion) && includes(types, type, types.existingPrimitive(kindAbsence));
}

export function operandMismatch(
    context: Context,
    site: NodeId,
    type: TypeId,
    expected: Expected,
    related: NodeId | null,
): Finding {
    const syntax = context.bindings.syntax();
    const types = context.headers.types();
    const origin = related === null ? null : syntax.span(related);
    const actual = term(context, type);
    return maybeAbsent(types, type)
        ? Finding.advised(new Advice(issueBODY03.diagnostic, expected, actual, absent), syntax.span(site), origin)
        : Finding.difference(issueBODY03, syntax.span(site), origin, expected, actual);
}

export class Destination implements ImplicitlyCopyable {
    readonly type: TypeId;
    // The access requested by the parameter or enclosing aggregate.
    readonly storage: PassingMode;
    private readonly related: NodeId | null;
    private readonly code: Code<Difference>;
    // Whether it is an element of the array for the remaining arguments.
    private readonly gathered: boolean;

    private constructor(
        type: TypeId,
        related: NodeId | null,
        code: Code<Difference>,
        gathered: boolean,
        storage: PassingMode,
    ) {
        this.storage = storage;
        this.gathered = gathered;
        this.type = type;
        this.related = related;
        this.code = code;
    }

    static value(type: TypeId, related: NodeId | null): Destination {
        return new Destination(type, related, issueBODY02, false, ownedPassing);
    }

    passing(access: PassingMode): Destination {
        return new Destination(this.type, this.related, this.code, this.gathered, access);
    }

    static field(type: TypeId, storage: PassingMode): Destination {
        return new Destination(type, null, issueBODY02, false, storage);
    }

    static parameter(type: TypeId, site: NodeId): Destination {
        return new Destination(type, site, issueCALL03, false, ownedPassing);
    }

    // The parameter of a built-in operation has no place in a source.
    static builtIn(type: TypeId): Destination {
        return new Destination(type, null, issueCALL03, false, ownedPassing);
    }

    // One of the arguments that this input takes as an array.
    element(types: Types): Destination {
        return new Destination(types.argument(this.type, 0), this.related, this.code, true, ownedPassing);
    }

    rejectLiteral(context: Context, node: NodeId, floating: boolean, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const other = this.related;
        const origin = other === null ? null : syntax.span(other);
        const expected = term(context, this.type);
        reports.report(
            Finding.difference(this.code, syntax.span(node), origin, expected, floating ? "Float" : "Integer"),
        );
    }

    fits(context: mut<Context>, rows: TypedRows, node: NodeId, value: TypedExpression, reports: mut<Reports>): boolean {
        const site = context.bindings.syntax().span(node);
        if (accepts(context.headers.types(), this.type, value.type, reports, site)) {
            return true;
        }
        if (reports.stopped()) {
            return false;
        }
        let places = returnPlaces(context, rows, value, this.type, reports);
        if (reports.stopped()) {
            return false;
        }
        if (rowCount(places) === 0) {
            this.reject(context, node, value.type, reports);
            return false;
        }
        const related = this.related;
        const first = related === null ? rowAt(places, 0) : context.bindings.syntax().span(related);
        let rest = createList<Span>();
        for (let position: uint32 = related === null ? 1 : 0; position < rowCount(places); position += 1) {
            appendRow(rest, rowAt(places, position));
        }
        const detail = new Difference(this.code.diagnostic, term(context, this.type), term(context, value.type));
        reports.report(Finding.compared(detail, site, first, move(rest)));
        return false;
    }

    reject(context: Context, node: NodeId, type: TypeId, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const related = this.related;
        const origin = related === null ? null : syntax.span(related);
        const types = context.headers.types();
        const wanted = term(context, this.type);
        const given = term(context, type);
        const test = maybeAbsent(types, type) && !includes(types, this.type, types.existingPrimitive(kindAbsence));
        const whole =
            this.gathered && hasElements(types.kind(type)) && includes(types, this.type, types.argument(type, 0));
        const advice = test ? absent : whole ? spreads : null;
        reports.report(
            advice !== null
                ? Finding.advised(new Advice(this.code.diagnostic, wanted, given, advice), syntax.span(node), origin)
                : Finding.difference(this.code, syntax.span(node), origin, wanted, given),
        );
    }
}
