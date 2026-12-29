/** [lld]
 * Close the proofs of native bounds and checked captures after layout construction and before handing off the program.
 * Owns: Sequence the stages, check every selected body and publish reachable instances
 * Excludes: Admission
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type Roots } from "../applications/entries.js";
import { Program } from "../rows/program.js";

export function compile(bindings: mut<Bindings>, roots: Roots, reports: mut<Reports>): Program | null {
    design();
}
