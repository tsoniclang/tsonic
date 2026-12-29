import { type Atomic, Load, Store, Init, CompareExchange, successOrder } from "../core/operations/machine.js";
import { is } from "../platform/core.js";
import { badOrder, type OrderMismatch } from "../types/builtins/orders.js";
import type { Types } from "../types/formation/formation.js";
import type { Relocation } from "./relocate.js";

export function invalidOrder(types: Types, map: Relocation, action: Atomic): OrderMismatch | null {
    const operation = action.action;
    if (is<Init>(operation)) {
        return null;
    }
    const success = map.projectOrder(types, successOrder(operation));
    return badOrder(
        is<Load>(operation),
        is<Store>(operation),
        success,
        is<CompareExchange>(operation) ? map.projectOrder(types, operation.failure) : null,
    );
}
