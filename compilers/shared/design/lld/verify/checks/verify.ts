/** [lld]
 * Owns: Run the walk, complete the facts and make the `Verified`
 *   Publish the last installations reaching each use of changeable storage on the
 *   settled owner walk. Include the original value on paths without a store.
 *   Compare whole-slot presence at consecutive settled entries to the same finalizer.
 *   Only slots changed in the intervening ownership log can differ. Charge each
 *   comparison interval to its protected operation. Keep the separate continuations
 *   and release work of each entry.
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
