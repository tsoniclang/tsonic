import { type uint32 } from "../platform/core.js";
import type { BuiltInTarget } from "../core/operations/call.js";
import { atomicValues, permits, permitsFailure } from "../types/builtins/orders.js";
import type { Types } from "../types/formation/formation.js";
import { type Relocation, projectedOrders } from "./relocate.js";

export function invalidOrder(types: Types, map: Relocation, target: BuiltInTarget): uint32 | null {
    if (target.pending === null) return null;
    const orders = projectedOrders(types, map, target);
    const first = atomicValues(target.operation);
    if (orders === null || first === null) return null;
    if (!permits(target.operation, orders.success)) return first;
    const failure = orders.failure;
    return failure !== null && !permitsFailure(orders.success, failure) ? first + 1 : null;
}
