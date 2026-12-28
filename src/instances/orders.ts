import type { uint32 } from "../platform/core.js";
import { kindWord } from "../types/domains/domains.js";
import type { BuiltInTarget } from "../core/operations/call.js";
import { atomicValues, badOrder, type OrderMismatch } from "../types/builtins/orders.js";
import type { Types } from "../types/formation/formation.js";
import { type Relocation, projectedOrders } from "./relocate.js";

export function invalidOrder(types: Types, map: Relocation, target: BuiltInTarget): OrderMismatch | null {
    if (target.pending === null) return null;
    const orders = projectedOrders(types, map, target);
    const first: uint32 | null = types.kind(target.type).same(kindWord) ? 1 : atomicValues(target.operation);
    if (orders === null || first === null) return null;
    return badOrder(target.operation, orders.success, orders.failure, first);
}
