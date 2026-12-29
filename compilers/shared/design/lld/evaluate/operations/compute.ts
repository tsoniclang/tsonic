/** [lld]
 * Owns: `Arithmetic` to `Test`
 * Excludes: arithmetic itself, which is in `types`
 */

import { design } from "../../design.js";
import { type Compute } from "../../core/operations/compute.js";
import type { Operand } from "../../core/storage/place.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type mut } from "../../platform/core.js";
import { type Fault } from "../../types/domains/operators.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";

export function booleanAt(machine: Machine, source: Source, code: Verified, operand: Operand): boolean {
    design();
}

export function compute(machine: mut<Machine>, source: Source, code: Verified, operation: Compute): Fault | null {
    design();
}
