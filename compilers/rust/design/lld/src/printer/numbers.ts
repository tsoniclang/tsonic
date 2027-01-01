/** [lld]
 * Format finite native floats directly from their bits, keeping width and signed zero.
 * Preserve non-finite bits and short formats with from_bits. A method receiver needs a
 * known type before method lookup. Group a negative literal when required by precedence.
 * Owns: Numeric literals.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Literal } from "../tree/literal.js";

/** [lld] Print an inferred machine integer without its suffix when its range bound, comparison or bitwise peer fixes the type. Keep explicit floating, grouped signed and wide constructors. */
export function inferredInteger(value: Literal): string | null {
    design();
}

export function numberText(value: Literal, grouped: boolean): string {
    design();
}
