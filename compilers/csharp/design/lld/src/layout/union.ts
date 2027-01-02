import { design } from "../design.js";
import type { Definitions } from "@program/targets/definitions";
import type { TypeNames } from "@program/types/public-names";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    design();
}

export function tagged(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] Whether both types have one struct: equal types, or a union and the same union with null. */
export function sameStruct(program: Program, first: TypeId, second: TypeId): boolean {
    design();
}

export function withAbsence(program: Program, type: TypeId): boolean {
    design();
}

export function armTag(program: Program, arm: TypeId): uint32 {
    design();
}

/** [lld] Return the sole non-null arm for a primitive, string, CLR handle or opaque CLR value with absence. Layout spells the selected payload in its own context. General sums and payloads with a separate lifetime retain a tag. */
export function nullablePayload(program: Program, type: TypeId): TypeId | null {
    design();
}

/** [lld] Shared names the payload set. Add Optional to a single named payload with absence. Bound the result once before allocating the C# identifier. */
export function carrierName(definitions: Definitions, type: TypeId): string {
    design();
}

/** [lld] Allocate one escaped field name per distinct nonzero arm tag in numeric tag order in the closed layout. An alternative in forms has the name of its class. Limit generated stems to 96 scalars before suffix allocation, ignoring @ for identity. The tag is the lookup key for retained, borrowed and widened representations. */
export function payloadNames(
    program: Program,
    names: TypeNames,
    products: TypeId[],
    forms: Map<uint32, string>,
): Map<uint32, string> {
    design();
}
