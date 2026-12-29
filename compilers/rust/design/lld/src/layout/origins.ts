/** [lld]
 * Owns: Input indices and result loan origins shared by layout and emit.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { ResultBinding } from "@types/rows/origins";
import type { CallSignature } from "@core/storage/signature";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";

export function originIndex(parameter: uint32 | null, receiver: boolean): uint32 {
    design();
}

export function lends(binding: ResultBinding, receiver: boolean, index: uint32): boolean {
    design();
}

export function lendsInput(program: Program, signature: CallSignature, index: uint32): boolean {
    design();
}
