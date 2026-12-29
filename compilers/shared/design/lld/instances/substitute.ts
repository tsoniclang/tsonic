/** [lld]
 * Owns: Substitute a verified body, its places, slots, operations, constants and targets
 * Close an operator requirement at the same point as an explicit copy. Use the evidence of
 * this application. Reuse the two prepared inputs, result and site in the existing scalar or
 * text operation or in a call to the proved method instance. Preserve the selected failure
 * and cleanup edges. No open operator target can reach a writer or evaluator.
 * Excludes: Choosing calls
 */

import { design } from "../design.js";
import type { Ways } from "../core/bodies/ways.js";
import { Body } from "../core/bodies/body.js";
import { type mut } from "../platform/core.js";
import type { Relocation } from "./relocate.js";
import type { SharedFields } from "./shared-fields.js";

export function substitute(fields: SharedFields, body: Body, map: Relocation, ways: Ways, selected: mut<Ways>): Body {
    design();
}
