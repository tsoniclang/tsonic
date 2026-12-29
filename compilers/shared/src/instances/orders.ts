import { type Atomic, Load, Store } from "../core/operations/machine.js";
import { is } from "../platform/core.js";
import { badOrder, type OrderMismatch } from "../types/builtins/orders.js";
import type { Types } from "../types/formation/formation.js";
import type { Relocation } from "./relocate.js";

export function invalidOrder(types: Types, map: Relocation, action: Atomic): OrderMismatch | null {
    const given = action.order;
    if (given === null) {
        return null;
    }
    const success = map.projectOrder(types, given);
    const failure = action.failure;
    return badOrder(
        is<Load>(action.action),
        is<Store>(action.action),
        success,
        failure === null ? null : map.projectOrder(types, failure),
    );
}
