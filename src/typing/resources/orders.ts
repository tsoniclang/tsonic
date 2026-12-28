import type { IdList } from "../../base/identity/list.js";
import { issueORDER01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { BuiltIn } from "../../types/builtins/operations.js";
import { type OrderArgument, type OrderChoice, MemoryOrder, permits, permitsFailure, selectOrders, sequential } from "../../types/builtins/orders.js";
import { kindUInt8 } from "../../types/domains/domains.js";
import { Scalar } from "../../types/domains/value.js";
import type { Context } from "../context/context.js";
import { Destination } from "../places/findings.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId, type TypedExpression, Faulty, Read, StaticRead } from "../rows/expressions.js";

export function orderDestination(context: Context): Destination {
    return Destination.value(context.headers.types().existingPrimitive(kindUInt8), null);
}

function argument(context: Context, rows: TypedRows, id: ExpressionId): OrderArgument | null {
    const value = rows.known.constant(rows.expressions, id);
    if (is<Scalar>(value)) return new MemoryOrder(value.bits.word3);
    let current = id;
    while (rows.known.settled(current)) {
        const part = rows.expressions.at(current).meaning;
        if (is<StaticRead>(part)) {
            const types = context.headers.types();
            return types.open(part.term) ? part.term : new MemoryOrder(types.staticValue(part.term).bits.word3);
        }
        if (!is<Read>(part)) break;
        const source = rows.known.initializer(part.local);
        if (source === null) break;
        current = source;
    }
    return null;
}

function checked(context: mut<Context>, rows: TypedRows, id: ExpressionId, reports: mut<Reports>): OrderArgument | null {
    const row = rows.expressions.at(id);
    if (is<Faulty>(row.meaning) || !orderDestination(context).fits(context, rows, row.node, row, reports)) return null;
    const order = argument(context, rows, id);
    if (order !== null) return order;
    reports.report(Finding.plain(issueORDER01, context.bindings.syntax().span(row.node), null));
    return null;
}

// The last written input is first in given. Orders never reach the runtime operand run.
export function orders(context: mut<Context>, rows: mut<TypedRows>, operation: BuiltIn, extra: IdList<TypedExpression>,
    reports: mut<Reports>): OrderChoice | null {
    const count = extra.count();
    if (count === 0) return selectOrders(operation, sequential, null);
    const first = extra.at(count - 1);
    // The evaluation pass discards this entire body. Validate the pair together when both are known.
    for (let i: uint32 = 0; i < count; i += 1) {
        if (rows.known.open(rows.expressions, extra.at(i))) {
            rows.awaiting = true;
            return selectOrders(operation, sequential, null);
        }
    }
    const success = checked(context, rows, first, reports);
    if (success === null) return null;
    if (is<MemoryOrder>(success) && !permits(operation, success)) {
        reports.report(Finding.plain(issueORDER01, context.bindings.syntax().span(rows.expressions.at(first).node), null));
        return null;
    }
    if (count === 1) return selectOrders(operation, success, null);
    const second = extra.at(0);
    const failure = checked(context, rows, second, reports);
    if (failure === null) return null;
    if (is<MemoryOrder>(failure) && !permitsFailure(is<MemoryOrder>(success) ? success : sequential, failure)) {
        reports.report(Finding.plain(issueORDER01, context.bindings.syntax().span(rows.expressions.at(second).node), null));
        return null;
    }
    return selectOrders(operation, success, failure);
}
