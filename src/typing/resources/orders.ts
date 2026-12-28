import type { IdList } from "../../base/identity/list.js";
import { issueCALL03, issueCONST03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { BuiltIn } from "../../types/builtins/operations.js";
import { type OrderArgument, type OrderChoice, MemoryOrder, badOrder, selectOrders, sequential } from "../../types/builtins/orders.js";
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
    reports.report(Finding.hinted(issueCONST03, context.bindings.syntax().span(row.node), null,
        "The memory order must be known at compile time."));
    return null;
}

// The last written input is first in given. Orders never reach the runtime operand run.
export function orders(context: mut<Context>, rows: mut<TypedRows>, operation: BuiltIn, extra: IdList<TypedExpression>,
    reports: mut<Reports>): OrderChoice | null {
    const count = extra.count();
    if (count === 0) return selectOrders(operation, sequential, null);
    const first = extra.at(count - 1);
    const second = extra.at(0);
    const awaitingSuccess = rows.known.open(rows.expressions, first);
    const awaitingFailure = count > 1 && rows.known.open(rows.expressions, second);
    if (awaitingSuccess || awaitingFailure) rows.awaiting = true;
    const success = awaitingSuccess ? null : checked(context, rows, first, reports);
    if (!awaitingSuccess && success === null) return null;
    const failure = count === 1 || awaitingFailure ? null : checked(context, rows, second, reports);
    if (count > 1 && !awaitingFailure && failure === null) return null;
    const invalid = badOrder(operation, success, failure, 0);
    if (invalid !== null) {
        const row = rows.expressions.at(invalid.input === 0 ? first : second);
        reports.report(Finding.difference(issueCALL03, context.bindings.syntax().span(row.node), null,
            invalid.expected, invalid.actual));
        return null;
    }
    // A body awaiting evaluation is discarded and rebuilt with the real arguments.
    return selectOrders(operation, success ?? sequential, failure);
}
