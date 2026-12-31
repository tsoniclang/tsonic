/** [lld]
 * Owns: Construction links and proof of an unchanged exclusive destination up to Replace (part 0)
 * Excludes: native storage uniqueness
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import { type Facts } from "../../core/bodies/verified.js";
import { type Step } from "../../core/storage/place.js";
import { type mut } from "../../platform/core.js";

export function equalStep(a: Step, b: Step): boolean {
    design();
}

/** [lld]
 * Trace a borrowing append to the direct read of a whole list or to the
 * underlying read of an unbounded read-only range. Bounded ranges and
 * consuming appends do not establish this prefix. All intervening uses
 * and cleanups still have to preserve the source. Refuse a construction
 * whose later part lends from the destination: compare the place of the
 * part, and the backing of every loan it reads through, with the
 * destination by the same comparison that finds a changing use.
 */
export function fillPrefixes(body: Body, facts: mut<Facts>): void {
    design();
}
