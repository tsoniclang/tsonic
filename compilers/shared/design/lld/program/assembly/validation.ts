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

/** [lld] A scalar view must be an owned explicit transfer between the
 * named type and its exact base. Require precisely the original payload
 * and no absence. Two siblings cannot authorize one another.
 */
export function matchesConversion(program: Program, code: Verified, id: OperationId, op: Widen): boolean {
    design();
}

/** [lld]
 * Check each closed instance and closure with its own ClosedOperations.
 * Check the typed references to types, constants, layouts, result origins,
 * signatures and targets against those rows, including operation-free leaves.
 * Keep duty replay and exclusion checks even for an unselected body.
 */
export function validateProgram(program: Program): boolean {
    design();
}
