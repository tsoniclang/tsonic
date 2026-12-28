import { kindChar, insideAt, type Kind, kindAbsence, kindBoolean, kindMap, kindSet, kindString, kindUnion, numeric, floating } from "../domains/domains.js";
import type { Types } from "../formation/formation.js";
import type { BuiltIn } from "../builtins/operations.js";
import { ownedPassing, type PassingMode, readPassing, type TypeId } from "../rows/type-rows.js";
import type { uint32 } from "../../platform/core.js";

// Whether values of this kind can be the keys of a map or a set.
export function isKey(kind: Kind): boolean {
    const domain = numeric(kind);
    return kind.same(kindString) || kind.same(kindBoolean) || kind.same(kindChar) || (domain !== null && !floating(domain));
}

// A search only reads a text. A number is smaller than a loan of it.
export function keyPassing(kind: Kind): PassingMode { return kind.same(kindString) ? readPassing : ownedPassing; }

function nullable(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindUnion)) return types.kind(type).same(kindAbsence);
    for (let position: uint32 = 0; position < types.alternativeCount(type); position += 1) {
        if (types.kind(types.alternative(type, position)).same(kindAbsence)) return true;
    }
    return false;
}

// Whether a value of this type has the operation. `null` would have two meanings if an element can be `null`.
// An open type can say yes here, and no in an instance.
export function allowed(types: Types, operation: BuiltIn, type: TypeId): boolean {
    if (!operation.effect.elements.misses) return true;
    const inside = insideAt(types.kind(type));
    return inside === null || !nullable(types, types.argument(type, inside));
}

// How an operation on a value of this type gets the input at this position.
export function passing(types: Types, operation: BuiltIn, type: TypeId, position: uint32): PassingMode {
    const mode = operation.inputs.at(position);
    const kind = types.kind(type);
    const key = position === 1 && mode.read() && (kind.same(kindMap) || kind.same(kindSet));
    return key ? keyPassing(types.kind(types.argument(type, 0))) : mode;
}
