/** [lld]
 * Data and work: Preview of a parenthesized head, of `async` before an arrow, of a conditional colon, of an extent
 *   after `new`, of an assignment to parts, and of a loop over items
 * Excludes: keeping speculative events
 * Skip an entire labelled tuple, constrained infer or conditional when probing a generic call.
 * Balance conditional question marks and colons independently of label colons. No kinds or names are
 * resolved by a probe.
 */

import { design } from "../../design.js";
import type { mut } from "../../platform/core.js";
import type { Scanner } from "../tokens/scan.js";
import { type Terminal } from "../tokens/terminals.js";

export function beginsParts(kind: Terminal): boolean {
    design();
}

export function assignsParts(scanner: mut<Scanner>): boolean {
    design();
}

export function beginsLabel(scanner: mut<Scanner>): boolean {
    design();
}

export function beginsVisit(scanner: mut<Scanner>): boolean {
    design();
}

export function beginsArrow(scanner: mut<Scanner>): boolean {
    design();
}

export function arrowBeforeAlternative(scanner: mut<Scanner>): boolean {
    design();
}

export function beginsAsync(scanner: mut<Scanner>, alternative: boolean): boolean {
    design();
}

export function arrayTarget(scanner: mut<Scanner>): boolean {
    design();
}
