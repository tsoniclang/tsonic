// Part 26 §6. The element and orders are static, the word and its values are ordinary inputs.
import { IdList } from "../../base/identity/list.js";
import { issueCALL03, issueCONST03, issueRESOURCE01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Primitive, primInit, primLoad, primStore, primExchange, primCompareExchange, primFetchAdd } from "../../names/declarations/standard.js";
import { Error, type mut } from "../../platform/core.js";
import { wordPayload } from "../../signatures/inputs/atomic.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type BuiltIn, builtWordInit, builtLoad, builtStore, builtAtomicExchange, builtCompareExchange, builtFetchAdd } from "../../types/builtins/operations.js";
import { type OrderArgument, MemoryOrder, badOrder, selectOrders } from "../../types/builtins/orders.js";
import { kindUInt8, kindVoid, kindWord } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import { writtenType } from "../inputs/static.js";
import { ResourceUse } from "./resources.js";

function operation(primitive: Primitive): BuiltIn {
    if (primitive.same(primInit)) return builtWordInit;
    if (primitive.same(primLoad)) return builtLoad;
    if (primitive.same(primStore)) return builtStore;
    if (primitive.same(primExchange)) return builtAtomicExchange;
    if (primitive.same(primCompareExchange)) return builtCompareExchange;
    if (primitive.same(primFetchAdd)) return builtFetchAdd;
    throw new Error("Unknown Word operation");
}

function order(context: mut<Context>, site: NodeId, head: NodeId, reports: mut<Reports>): OrderArgument | null {
    const domain = context.headers.types().existingPrimitive(kindUInt8);
    const term = writtenType(context, site, head, domain, reports);
    if (term === null) return null;
    const types = context.headers.types();
    if (types.staticDomain(term) === null) {
        reports.report(Finding.hinted(issueCONST03, context.bindings.syntax().span(site), null, "Supply a static uint8 memory order."));
        return null;
    }
    return types.open(term) ? term : new MemoryOrder(types.staticValue(term).bits.word3);
}

function wordType(context: mut<Context>, site: NodeId, element: TypeId, addition: boolean, reports: mut<Reports>): TypeId | null {
    if (!wordPayload(context.bindings, context.headers.types(), element, addition)) {
        reports.report(Finding.hinted(issueRESOURCE01, context.bindings.syntax().span(site), null,
            addition ? "fetchAdd requires an integer word." : "A word requires an integer, boolean or native pointer."));
        return null;
    }
    let actuals = new IdList<TypeRow>();
    actuals.append(element);
    return context.headers.editTypes().library(kindWord, actuals);
}

export function wordInit(context: mut<Context>, site: NodeId, element: TypeId, reports: mut<Reports>): ResourceUse | null {
    const word = wordType(context, site, element, false, reports);
    return word === null ? null : ResourceUse.word(builtWordInit, word, element, word, null);
}

export function wordCall(context: mut<Context>, list: NodeId, head: NodeId, primitive: Primitive,
    reports: mut<Reports>): ResourceUse | null {
    const syntax = context.bindings.syntax();
    const op = operation(primitive);
    const count = syntax.childCount(list);
    const site = syntax.child(list, 0);
    const first = count === 1 ? null : syntax.child(list, 1);
    const second = count === 3 ? syntax.child(list, 2) : null;
    const element = writtenType(context, site, head, null, reports);
    if (element === null) return null;
    if (first === null) return wordInit(context, site, element, reports);
    const word = wordType(context, site, element, op.same(builtFetchAdd), reports);
    if (word === null) return null;
    const success = order(context, first, head, reports);
    if (success === null) return null;
    const failure = second !== null ? order(context, second, head, reports) : null;
    if (second !== null && failure === null) return null;
    const bad = badOrder(op, success, failure, 1);
    if (bad !== null) {
        const places = context.bindings.syntax();
        const at = bad.input === 1 || second === null ? first : second;
        reports.report(Finding.difference(issueCALL03, places.span(at), places.span(head), bad.expected, bad.actual));
        return null;
    }
    const result = op.same(builtStore) ? context.headers.types().existingPrimitive(kindVoid) : element;
    return ResourceUse.word(op, word, element, result, selectOrders(op, success, failure));
}
