import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindBoolean, kindChar, kindNever, kindString } from "../../types/domains/domains.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import { invalidOperand, term } from "../places/findings.js";

// Whether `+` joins these two. A wrong other side is reported with the text as the reason.
export function joins(context: Context, left: TypedExpression, right: TypedExpression): boolean {
    const types = context.headers.types();
    return types.kind(left.type).same(kindString) || types.kind(right.type).same(kindString);
}

export function sound(context: Context, left: TypedExpression, right: TypedExpression, reports: mut<Reports>): boolean {
    const types = context.headers.types();
    const first = types.kind(left.type).same(kindString);
    const other = first ? right : left;
    const kind = types.kind(other.type);
    if (kind.same(kindString) || kind.same(kindChar) || kind.same(kindNever)) {
        return true;
    }
    invalidOperand(
        context,
        other,
        term(context, types.existingPrimitive(kindString)),
        first ? left.node : right.node,
        reports,
    );
    return false;
}

function joined(context: Context, rows: mut<TypedRows>, node: NodeId, parts: IdList<TypedExpression>): ExpressionId {
    const text = rows.joining(parts);
    return rows.expression(node, context.headers.types().existingPrimitive(kindString), text);
}

// `a + b`. One text and another text or a single character.
export function join(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    let parts = new IdList<TypedExpression>();
    parts.append(left);
    parts.append(right);
    return joined(context, rows, node, parts);
}

// The parts of a template, in their order.
export function woven(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    parts: IdList<TypedExpression>,
    reports: mut<Reports>,
): ExpressionId | null {
    const types = context.headers.types();
    let valid = true;
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const value: TypedExpression = rows.expressions.at(parts.at(position));
        const kind = types.kind(types.representation(value.type));
        if (is<Faulty>(value.meaning)) {
            valid = false;
        } else if (
            !kind.numeric() &&
            !kind.same(kindString) &&
            !kind.same(kindBoolean) &&
            !kind.same(kindChar) &&
            !kind.same(kindNever)
        ) {
            invalidOperand(context, value, "Scalar", null, reports);
            valid = false;
        }
    }
    return valid ? joined(context, rows, node, parts) : null;
}
