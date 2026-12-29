/** [lld]
 * Owns: Numeric literals.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Literal } from "../tree/literal.js";

export function numberText(value: Literal, grouped: boolean): string {
    design();
}
