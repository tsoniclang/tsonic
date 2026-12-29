import type { BuiltInTarget } from "../core/operations/call.js";
import { badOrder, type OrderMismatch } from "../types/builtins/orders.js";
import type { Types } from "../types/formation/formation.js";
import type { Relocation } from "./relocate.js";

export function invalidOrder(types: Types, map: Relocation, target: BuiltInTarget): OrderMismatch | null {
    const orders = map.projectedOrders(types, target);
    return orders === null ? null : badOrder(target.operation, orders.success, orders.failure);
}
