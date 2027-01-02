import { design } from "../design.js";
import type { Definitions } from "@program/targets/definitions";
import type { Type } from "../tree/type.js";
import type { Generics } from "./generic/classes.js";
import type { Shapes } from "./size.js";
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

/** [lld]
 * The number of an alternative of a union, zero for absence. All applications of a generic class have the number of the
 * first application, since one struct and one body stand for them. In a union with two applications of one class each
 * keeps its own. HLD 01c, "The number of an alternative".
 */
export function armTag(program: Program, generics: Generics, union: TypeId, arm: TypeId): uint32 {
    design();
}

/** [lld]
 * The number of an alternative in an existing value: the union of its struct, or of the struct that it was lent from,
 * decides, also where the checked type at this place has fewer alternatives.
 */
export function storedTag(shapes: Shapes, native: Type, union: TypeId, arm: TypeId): uint32 {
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
    generics: Generics,
    names: TypeNames,
    products: TypeId[],
    forms: Map<uint32, string>,
): Map<uint32, string> {
    design();
}
