import type { Reports } from "../diagnostics/reports.js";
import { is, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { kindBoolean, kindNever, kindString, kindVoid, numeric } from "../types/domains.js";
import { compareText, compareTruth, type CompareSubject } from "../types/operators.js";
import { accepts } from "../types/relations.js";
import { typeName } from "../types/type-names.js";
import type { TypeId } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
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

// A known test controls execution only. Both arms have already been checked at the point of selection.
export function knownTest(operand: TypedExpression): boolean | null {
    const meaning = operand.meaning;
    return is<Scalar>(meaning) ? meaning.booleanValue() : null;
}

export function choiceType(context: Context, node: NodeId, first: TypedExpression, second: TypedExpression,
    reports: mut<Reports>): TypeId | null {
    if (is<Faulty>(first.meaning) || is<Faulty>(second.meaning)) return null;
    const types = context.headers.types();
    const site = context.bindings.syntax().span(node);
    if (accepts(types, first.type, second.type, reports, site)) return first.type;
    if (reports.stopped()) return null;
    if (accepts(types, second.type, first.type, reports, site)) return second.type;
    if (reports.stopped()) return null;
    return invalidOperand(context, second, typeName(types.kind(first.type)), first.node, reports);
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
    if (domain === null && !subject.same(kindBoolean) && !subject.same(kindString) && !subject.same(kindNever)) {
        return invalidOperand(context, left, "Scalar", null, reports);
    }
    if (!first.same(kindNever) && !second.same(kindNever) && !left.type.same(right.type)) {
        return invalidOperand(context, right, typeName(first), left.node, reports);
    }
    if (domain !== null) return domain;
    return subject.same(kindString) ? compareText : compareTruth;
}
