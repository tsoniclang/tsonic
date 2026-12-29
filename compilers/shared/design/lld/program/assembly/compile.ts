/** [lld]
 * Close the proofs of native bounds and checked captures after layout construction and before handing off the program.
 * Owns: Sequence the stages, check every selected body and publish reachable instances
 * Excludes: Admission
 */

import type { InspectedHeaders } from "../../signatures/types/annotations.js";
import type { Sources } from "../templates/sources.js";
import type { Types } from "../../types/formation/formation.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type Roots } from "../applications/entries.js";
import { Program } from "../rows/program.js";

export class Evidence {
    headers: InspectedHeaders;
    sources: Sources | null;
    types: Types | null;
    constructor() {
        design();
    }
}

export function compile(
    bindings: mut<Bindings>,
    roots: Roots,
    reports: mut<Reports>,
    evidence: mut<Evidence>,
): Program | null {
    design();
}
