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

export function fillPrefixes(body: Body, facts: mut<Facts>): void {
    design();
}
