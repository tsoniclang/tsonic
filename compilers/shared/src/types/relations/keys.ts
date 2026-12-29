import { insideAt, kindAbsence, kindUnion } from "../domains/domains.js";
import type { Types } from "../formation/formation.js";
import type { BuiltIn } from "../builtins/operations.js";
import { type TypeId } from "../rows/type-rows.js";
import type { uint32 } from "../../platform/core.js";

function nullable(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindUnion)) {
        return types.kind(type).same(kindAbsence);
    }
    for (let position: uint32 = 0; position < types.alternativeCount(type); position += 1) {
        if (types.kind(types.alternative(type, position)).same(kindAbsence)) {
            return true;
        }
    }
    return false;
}

// Whether a value of this type has the operation. `null` would have two meanings if an element can be `null`.
// An open type can say yes here, and no in an instance.
export function allowed(types: Types, operation: BuiltIn, type: TypeId): boolean {
    if (!operation.effect.elements.misses) {
        return true;
    }
    const inside = insideAt(types.kind(type));
    return inside === null || !nullable(types, types.argument(type, inside));
}
