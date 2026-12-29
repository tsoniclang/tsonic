// Part 26 §6. The element and orders are static, the word and its values are ordinary inputs.
import { IdList } from "../../base/identity/list.js";
import { issueRESOURCE01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    type Primitive,
    primInit,
    primLoad,
    primStore,
    primExchange,
    primCompareExchange,
    primFetchAdd,
} from "../../names/declarations/standard.js";
import { Error, type mut } from "../../platform/core.js";
import { wordPayload } from "../../signatures/inputs/atomic.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    type BuiltIn,
    builtWordInit,
    builtLoad,
    builtStore,
    builtAtomicExchange,
    builtCompareExchange,
    builtFetchAdd,
} from "../../types/builtins/operations.js";
import { wordOrders } from "./orders.js";
import { kindVoid, kindWord } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import { writtenType } from "../inputs/static.js";
import { ResourceUse } from "./resources.js";

function operation(primitive: Primitive): BuiltIn {
    if (primitive.same(primInit)) {
        return builtWordInit;
    }
    if (primitive.same(primLoad)) {
        return builtLoad;
    }
    if (primitive.same(primStore)) {
        return builtStore;
    }
    if (primitive.same(primExchange)) {
        return builtAtomicExchange;
    }
    if (primitive.same(primCompareExchange)) {
        return builtCompareExchange;
    }
    if (primitive.same(primFetchAdd)) {
        return builtFetchAdd;
    }
    throw new Error("Unknown Word operation");
}

function wordType(
    context: mut<Context>,
    site: NodeId,
    element: TypeId,
    addition: boolean,
    reports: mut<Reports>,
): TypeId | null {
    if (!wordPayload(context.bindings, context.headers.types(), element, addition)) {
        reports.report(
            Finding.hinted(
                issueRESOURCE01,
                context.bindings.syntax().span(site),
                null,
                addition
                    ? "fetchAdd requires an integer word."
                    : "A word requires an integer, boolean or native pointer.",
            ),
        );
        return null;
    }
    let actuals = new IdList<TypeRow>();
    actuals.append(element);
    return context.headers.editTypes().library(kindWord, actuals);
}

export function wordInit(
    context: mut<Context>,
    site: NodeId,
    element: TypeId,
    reports: mut<Reports>,
): ResourceUse | null {
    const word = wordType(context, site, element, false, reports);
    return word === null ? null : ResourceUse.word(builtWordInit, word, element, word, null);
}

export function wordCall(
    context: mut<Context>,
    list: NodeId,
    head: NodeId,
    primitive: Primitive,
    reports: mut<Reports>,
): ResourceUse | null {
    const syntax = context.bindings.syntax();
    const op = operation(primitive);
    const site = syntax.child(list, 0);
    const element = writtenType(context, site, head, null, reports);
    if (element === null) {
        return null;
    }
    if (op.same(builtWordInit)) {
        return wordInit(context, site, element, reports);
    }
    const word = wordType(context, site, element, op.same(builtFetchAdd), reports);
    if (word === null) {
        return null;
    }
    const orders = wordOrders(context, op, head, list, reports);
    if (orders === null) {
        return null;
    }
    const result = op.same(builtStore) ? context.headers.types().existingPrimitive(kindVoid) : element;
    return ResourceUse.word(op, word, element, result, orders);
}
