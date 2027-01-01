import { design } from "../../design.js";
import type { TypeNames } from "@program/types/public-names";
import type { TypeId } from "@types/rows/type-rows";

export function qualifiedProduct(
    naming: TypeNames,
    type: TypeId,
    stems: Set<string>,
    used: Set<string>,
    style: boolean,
): string {
    design();
}

/** [lld] Reserve generated siblings and nested layout types. Resolve method collisions inside their actual owner. */
export function reservedProduct(name: string): boolean {
    design();
}

/** [lld] Allocate one product identifier after the reserved names of its declaration space. */
export function productName(name: string, taken: mut<Set<string>>): string {
    design();
}
