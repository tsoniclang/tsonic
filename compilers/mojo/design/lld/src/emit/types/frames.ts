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

export function writeFrames(link: mut<Link>): void {
    design();
}
