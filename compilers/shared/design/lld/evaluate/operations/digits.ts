/** [lld]
 * Owns: a number as text, with the fewest digits at the selected precision, including the distinct 16-bit formats.
 *   Scale the value into its own decimal decade before testing the nearest shorter candidates, also when the rounding
 *   interval contains the next power of ten
 * Excludes: texts of other values
 */

import { design } from "../../design.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";

export function numberText(bits: NumericBits, domain: NumericDomain): string {
    design();
}
