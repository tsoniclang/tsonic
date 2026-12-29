/** [lld]
 * Owns: Sequence the stages, check every selected body and publish reachable instances
 * Excludes: Admission
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { NativeSlots } from "../../types/formation/formation.js";
import { type Roots } from "../applications/entries.js";
import { Program } from "../rows/program.js";

export function compile(
    bindings: mut<Bindings>,
    roots: Roots,
    slots: NativeSlots | null,
    reports: mut<Reports>,
): Program | null {
    design();
}
