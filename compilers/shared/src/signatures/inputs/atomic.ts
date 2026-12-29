import type { Bindings } from "../../names/resolution/scopes.js";
import { atomicElement, atomicInteger } from "../../types/builtins/orders.js";
import { kindNominal } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { addressField } from "./categories.js";

// Shared LLD 9 §7. Unlike a native field the address itself cannot be optional.
export function atomicPayload(bindings: Bindings, types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return atomicElement(
        kind,
        kind.same(kindNominal) && types.argumentCount(type) === 1 && addressField(bindings, types, type),
    );
}

// A generic word has its width checked at each closed layout.
export function wordPayload(bindings: Bindings, types: Types, type: TypeId, addition: boolean): boolean {
    const kind = types.kind(type);
    return kind.open() || (addition ? atomicInteger(kind) : atomicPayload(bindings, types, type));
}
