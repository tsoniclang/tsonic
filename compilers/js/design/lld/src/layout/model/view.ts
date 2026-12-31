import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { uint32 } from "@platform/core";

export const methodsName = "methods";
export const valueName = "value";
export const releaseName = "release";
export const stepName = "step";

/** [lld] Derive the property of this requirement from the shared contract name. All deliveries and uses of that position apply the same escapes. */
export function memberName(program: Program, type: TypeId, position: uint32): string {
    design();
}
