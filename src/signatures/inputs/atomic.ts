import type { Bindings } from "../../names/resolution/scopes.js";
import { atomicInteger } from "../../types/builtins/orders.js";
import { kindBoolean, kindNominal } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { addressField } from "./categories.js";

// Shared LLD 9 §7. Unlike a native field the address itself cannot be optional.
export function atomicPayload(bindings: Bindings, types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return kind.same(kindBoolean) || atomicInteger(kind) || (kind.same(kindNominal) && types.argumentCount(type) === 1 && addressField(bindings, types, type));
}
