/** [lld]
 * Owns: Check the complete candidate and every referenced body before publication
 * Excludes: Construction of the rows
 */

import { design } from "../../design.js";
import { Widen } from "../../core/operations/build.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { InstanceId } from "../../core/storage/key.js";
import { type InterfaceLayout } from "../../core/storage/layout.js";
import type { CallSignature } from "../../core/storage/signature.js";
import { type uint32 } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Program, ProgramRows } from "../rows/program.js";

export function validValueGraph(rows: ProgramRows): boolean {
    design();
}

export function matchesRequirement(
    rows: ProgramRows,
    seen: TypeId,
    concrete: TypeId,
    required: CallSignature,
    actual: CallSignature,
): boolean {
    design();
}

export function matchesImplementation(
    program: Program,
    layout: InterfaceLayout,
    concrete: TypeId,
    position: uint32,
    id: InstanceId,
): boolean {
    design();
}

export function matchesConversion(program: Program, code: Verified, id: OperationId, op: Widen): boolean {
    design();
}

export function validateProgram(program: Program): boolean {
    design();
}
