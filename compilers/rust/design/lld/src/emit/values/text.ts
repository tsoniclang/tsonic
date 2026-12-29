/** [lld]
 * Owns: Construction of a native String.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import { type uint32 } from "@platform/core";
import { type Kind } from "@types/domains/domains";

/** [lld] Give the UTF-8 display bound of the supplied primitive domain. Zero requests the observed length of text, including a rendered real. */
export function bound(kind: Kind): uint32 {
    design();
}
