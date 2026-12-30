/** [lld]
 * Owns: Physical storage and access of packed fields.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import { type PackedPlacement } from "@core/storage/packed";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type FieldNames } from "./class.js";

export function storageWrapper(plan: PackedPlacement, logical: uint32): string | null {
    design();
}

export function fieldPath(program: Program, names: FieldNames, type: TypeId, position: uint32): string {
    design();
}
