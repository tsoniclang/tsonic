/** [lld]
 * Owns: The step and close entry points of the selected frame family.
 * Excludes: Computing producer nesting or scanning body control.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Link } from "../frame/link.js";

export const stepFrames = "stepframes";
export const closeFrames = "closeframes";
export const closeInline = "closeinline";

/** [lld] Immediate tasks hold just Base[T]. They have a close number but no resumable step. On abandonment take the provisional result if occupied and the selected type needs release. Free its storage in finally even on failed release. */
export function writeFrames(link: mut<Link>): void {
    design();
}
