/** [lld]
 * Owns: Run the walk, complete the facts and make the `Verified`
 * Excludes: Publishing a program
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import { Verified } from "../../core/bodies/verified.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import type { Effects } from "../effects/effects.js";
import type { Evidence } from "../state/evidence.js";
import type { Handover } from "../releases/handover.js";

export function verify(
    body: owned<Body>,
    effects: Effects,
    evidence: Evidence,
    handover: mut<Handover>,
    reports: mut<Reports>,
): Verified | null {
    design();
}
