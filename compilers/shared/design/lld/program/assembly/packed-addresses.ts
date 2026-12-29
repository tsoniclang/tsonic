/** [lld]
 * Owns: Where a packed field becomes a loan, and the refusal of a misaligned one
 * Excludes: A copy, move or write of the field
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { PackedStorage } from "../rows/packed.js";
import type { Program } from "../rows/program.js";

export function packedStorage(program: Program, bindings: Bindings, reports: mut<Reports>): PackedStorage | null {
    design();
}
