import { issueBODY03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { Binary, Conditional } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import { kindBoolean, kindNever, kindString, kindUnion, kindVoid, numeric } from "../types/domains.js";
import { compareIdentity, compareText, compareTruth, type CompareSubject } from "../types/operators.js";
import { accepts, joinAbsence } from "../types/relations.js";
import { typeName } from "../types/type-names.js";
import { ClassType, type TypeId } from "../types/type-rows.js";
import type { Context } from "./context.js";
import type { TypedRows } from "./body.js";
import { type ExpressionId, Faulty, type TypedExpression } from "./expressions.js";
import { invalidOperand } from "./findings.js";
import { held, shown } from "./interfaces.js";
import type { Offer } from "./overloads.js";

export function condition(context: Context, operand: TypedExpression, reports: mut<Reports>): boolean {
    if (is<Faulty>(operand.meaning)) return false;
    const kind = context.headers.types().kind(operand.type);
    if (kind.same(kindBoolean) || kind.same(kindNever)) return true;
    invalidOperand(context, operand, "Boolean", null, reports);
    return false;
}


// The two arms as the choice holds them.
export class Join implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(type: TypeId, yes: ExpressionId, no: ExpressionId) {
        this.type = type;
        this.yes = yes;
        this.no = no;
    }
}

export class ChoiceSite implements ImplicitlyCopyable {
    private readonly node: NodeId;
    private readonly expected: TypeId | null;
    private readonly offer: Offer | null;

    constructor(node: NodeId, expected: TypeId | null, offer: Offer | null) {
        this.node = node;
        this.expected = expected;
        this.offer = offer;
    }

    // The typed operands omit grouping. A diagnostic names the full written expression on each side.
    private mismatch(context: Context, left: TypeId, right: TypeId, reports: mut<Reports>): null {
        const syntax = context.bindings.syntax();
        const data = syntax.production(this.node);
        if (!is<Binary | Conditional>(data)) throw new Error("Expected a choice");
        const first = is<Binary>(data) ? data.left : data.consequent;
        const second = is<Binary>(data) ? data.right : data.alternative;
        const types = context.headers.types();
        reports.report(Finding.difference(issueBODY03, syntax.span(second.of(this.node)), syntax.span(first.of(this.node)),
            typeName(types.kind(left)), typeName(types.kind(right))));
        return null;
    }

    // The type of the choice if one type includes the other, or if they differ only in absence.
    private common(context: mut<Context>, first: TypeId, second: TypeId, reports: mut<Reports>): TypeId | null {
        const site = context.bindings.syntax().span(this.node);
        const types = context.headers.types();
        if (accepts(types, first, second, reports, site)) return first;
        if (reports.stopped()) return null;
        if (accepts(types, second, first, reports, site)) return second;
        if (reports.stopped()) return null;
        const expected = this.expected;
        if (expected !== null && types.kind(expected).same(kindUnion)
            && accepts(types, expected, first, reports, site) && accepts(types, expected, second, reports, site)) return expected;
        return reports.stopped() ? null : joinAbsence(context.headers.editTypes(), first, second, reports, site);
    }

    // Each arm by itself becomes an interface value. Null if this destination does not take both.
    private converted(context: mut<Context>, rows: mut<TypedRows>, to: TypeId, arms: Join, reports: mut<Reports>): Join | null {
        const site = context.bindings.syntax().span(this.node);
        const yes = shown(context, rows, to, arms.yes, reports);
        const no = shown(context, rows, to, arms.no, reports);
        if (yes.same(arms.yes) && no.same(arms.no)) return null;
        const first = rows.expressions.at(yes).type;
        const second = rows.expressions.at(no).type;
        const types = context.headers.types();
        if (!accepts(types, to, first, reports, site) || !accepts(types, to, second, reports, site)) return null;
        const type = accepts(types, first, second, reports, site) ? first
            : accepts(types, second, first, reports, site) ? second : to;
        return reports.stopped() ? null : new Join(type, yes, no);
    }

    private fits(context: mut<Context>, to: TypeId, first: TypeId, second: TypeId, reports: mut<Reports>): boolean {
        const site = context.bindings.syntax().span(this.node);
        const yes = held(context, to, first, site, reports);
        const no = held(context, to, second, site, reports);
        const types = context.headers.types();
        return accepts(types, to, yes, reports, site) && accepts(types, to, no, reports, site);
    }

    // The arms fit exactly one of the parameters that the candidates have here.
    private offered(context: mut<Context>, rows: mut<TypedRows>, offer: Offer, arms: Join, reports: mut<Reports>): Join | null {
        const wanted = offer.types(context, rows);
        let found: TypeId | null = null;
        for (let i: uint32 = 0; i < wanted.count(); i += 1) {
            const fits = this.fits(context, wanted.at(i), rows.expressions.at(arms.yes).type, rows.expressions.at(arms.no).type, reports);
            if (reports.stopped() || (fits && found !== null)) return null;
            if (fits) found = wanted.at(i);
        }
        return found === null ? null : this.converted(context, rows, found, arms, reports);
    }

    join(context: mut<Context>, rows: mut<TypedRows>, yes: ExpressionId, no: ExpressionId, reports: mut<Reports>): Join | null {
        const first: TypedExpression = rows.expressions.at(yes);
        const second: TypedExpression = rows.expressions.at(no);
        if (is<Faulty>(first.meaning) || is<Faulty>(second.meaning)) return null;
        const arms = new Join(first.type, yes, no);
        if (first.type.same(second.type)) return arms;
        const expected = this.expected;
        const result = expected === null ? null : this.converted(context, rows, expected, arms, reports);
        if (result !== null || reports.stopped()) return result;
        const type = this.common(context, first.type, second.type, reports);
        if (reports.stopped()) return null;
        if (type !== null) return new Join(type, yes, no);
        const offer = this.offer;
        const chosen = offer === null ? null : this.offered(context, rows, offer, arms, reports);
        if (chosen !== null || reports.stopped()) return chosen;
        return this.mismatch(context, first.type, second.type, reports);
    }
}

// Only these objects can be told apart.
function isReference(context: Context, type: TypeId): boolean {
    const shape = context.headers.types().at(type).shape;
    return is<ClassType>(shape) && context.bindings.hasReferenceDecorator(shape.declaration);
}

export function equality(context: Context, left: TypedExpression, right: TypedExpression,
    reports: mut<Reports>): CompareSubject | null {
    const types = context.headers.types();
    const first = types.kind(left.type);
    const second = types.kind(right.type);
    if (first.same(kindVoid)) return invalidOperand(context, left, "Scalar", null, reports);
    if (second.same(kindVoid)) return invalidOperand(context, right, "Scalar", null, reports);
    const subject = first.same(kindNever) ? second : first;
    const domain = numeric(subject);
    const identity = isReference(context, first.same(kindNever) ? right.type : left.type);
    if (!identity && domain === null && !subject.same(kindBoolean) && !subject.same(kindString) && !subject.same(kindNever)) {
        return invalidOperand(context, left, "Scalar", null, reports);
    }
    if (!first.same(kindNever) && !second.same(kindNever) && !left.type.same(right.type)) {
        return invalidOperand(context, right, typeName(first), left.node, reports);
    }
    if (domain !== null) return domain;
    if (identity) return compareIdentity;
    return subject.same(kindString) ? compareText : compareTruth;
}
