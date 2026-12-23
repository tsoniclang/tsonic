import { issueBODY03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import { Binary, Conditional } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import { kindBoolean, kindNever, kindString, kindUnion, kindVoid, numeric } from "../types/domains.js";
import { compareIdentity, compareText, compareTruth, type CompareSubject } from "../types/operators.js";
import { accepts, joinAbsence } from "../types/relations.js";
import { typeName } from "../types/type-names.js";
import { ClassType, type TypeId } from "../types/type-rows.js";
import type { Context } from "./context.js";
import { Faulty, type TypedExpression } from "./expressions.js";
import { invalidOperand } from "./findings.js";

export function condition(context: Context, operand: TypedExpression, reports: mut<Reports>): boolean {
    if (is<Faulty>(operand.meaning)) return false;
    const kind = context.headers.types().kind(operand.type);
    if (kind.same(kindBoolean) || kind.same(kindNever)) return true;
    invalidOperand(context, operand, "Boolean", null, reports);
    return false;
}


export class ChoiceSite implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly expected: TypeId | null;

    constructor(node: NodeId, expected: TypeId | null) {
        this.node = node;
        this.expected = expected;
    }

    // The typed operands omit grouping. A diagnostic names the full written expression on each side.
    mismatch(context: Context, left: TypeId, right: TypeId, reports: mut<Reports>): null {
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
}

export function choiceType(context: mut<Context>, request: ChoiceSite, first: TypedExpression, second: TypedExpression,
    reports: mut<Reports>): TypeId | null {
    if (is<Faulty>(first.meaning) || is<Faulty>(second.meaning)) return null;
    const types = context.headers.types();
    const site = context.bindings.syntax().span(request.node);
    if (accepts(types, first.type, second.type, reports, site)) return first.type;
    if (reports.stopped()) return null;
    if (accepts(types, second.type, first.type, reports, site)) return second.type;
    if (reports.stopped()) return null;
    const expected = request.expected;
    if (expected !== null && types.kind(expected).same(kindUnion)
        && accepts(types, expected, first.type, reports, site) && accepts(types, expected, second.type, reports, site)) {
        return expected;
    }
    if (reports.stopped()) return null;
    const joined = joinAbsence(context.headers.editTypes(), first.type, second.type, reports, site);
    if (joined !== null || reports.stopped()) return joined;
    return request.mismatch(context, first.type, second.type, reports);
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
