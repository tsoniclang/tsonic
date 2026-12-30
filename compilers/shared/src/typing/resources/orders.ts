// Part 26 §6. Order arguments are static uint8 terms, never runtime operands.
import { issueCALL03, issueCONST03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type BuiltIn, builtLoad, builtStore, builtCompareExchange } from "../../types/builtins/operations.js";
import { type OrderArgument, OrderChoice, MemoryOrder, badOrder } from "../../types/builtins/orders.js";
import { kindUInt8 } from "../../types/domains/domains.js";
import type { Context } from "../context/context.js";
import { writtenType } from "../inputs/static.js";

function order(context: mut<Context>, site: NodeId, head: NodeId, reports: mut<Reports>): OrderArgument | null {
    const domain = context.headers.types().existingPrimitive(kindUInt8);
    const term = writtenType(context, site, head, domain, reports);
    if (term === null) {
        return null;
    }
    const types = context.headers.types();
    const actual = types.staticDomain(term);
    if (actual === null || !actual.same(domain)) {
        reports.report(
            Finding.hinted(
                issueCONST03,
                context.bindings.syntax().span(site),
                null,
                "Supply a static uint8 memory order.",
            ),
        );
        return null;
    }
    if (types.open(term)) {
        return term;
    }
    const value = types.staticValue(term);
    if (is<string>(value)) {
        reports.report(Finding.plain(issueCONST03, context.bindings.syntax().span(site), null));
        return null;
    }
    return new MemoryOrder(value.bits.word3);
}

export function wordOrders(
    context: mut<Context>,
    op: BuiltIn,
    head: NodeId,
    list: NodeId,
    reports: mut<Reports>,
): OrderChoice | null {
    const first = context.bindings.syntax().child(list, 1);
    const second = op.same(builtCompareExchange) ? context.bindings.syntax().child(list, 2) : null;
    const success = order(context, first, head, reports);
    if (success === null) {
        return null;
    }
    const failure = second !== null ? order(context, second, head, reports) : null;
    if (second !== null && failure === null) {
        return null;
    }
    const bad = badOrder(op.same(builtLoad), op.same(builtStore), success, failure);
    if (bad !== null) {
        const places = context.bindings.syntax();
        const at = bad.input === 1 || second === null ? first : second;
        reports.report(Finding.difference(issueCALL03, places.span(at), places.span(head), bad.expected, bad.actual));
        return null;
    }
    return new OrderChoice(success, failure);
}
