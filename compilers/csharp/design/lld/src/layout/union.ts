import { design } from "../../design.js";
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

export function armTag(program: Program, arm: TypeId): uint32 {
    design();
}

export function optionalText(program: Program, type: TypeId): uint32 | null {
    design();
}

/** [lld] Group by withoutAbsence and preserve the shared alias of either form ahead of composition. For anonymous unions use Optional plus the sole payload or up to three non-null closed names joined by Or, with More for remaining alternatives. Bound the entire generated stem to 96 scalars. */
export function carrierName(program: Program, names: TypeNames, type: TypeId): string {
    design();
}

/** [lld] Allocate one escaped field name per distinct nonzero arm tag in numeric tag order in the closed layout. Limit generated stems to 96 scalars before suffix allocation, ignoring @ for identity. The tag is the lookup key for retained, borrowed and widened representations. */
export function payloadNames(program: Program, names: TypeNames, products: TypeId[]): Map<uint32, string> {
    design();
}
