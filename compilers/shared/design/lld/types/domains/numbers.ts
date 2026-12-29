/** [lld]
 * Data and work: Read signed decimal text. Apply the sign and encode literal bits at the destination width with ties
 *   to even; the width of a number type, and whether one integer type has every number of another. A backend uses
 *   these answers too
 * Excludes: host-number coercion
 */

import { design } from "../../design.js";
import type { SourceText } from "../../platform/text.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type uint32 } from "../../platform/core.js";
import { type Wide } from "../../platform/wide.js";
import { Literal } from "./literals.js";

export function widthOf(domain: NumericDomain): uint32 {
    design();
}

export function signedInteger(domain: NumericDomain): boolean {
    design();
}

export function fractionOf(domain: NumericDomain): uint32 {
    design();
}

export function biasOf(domain: NumericDomain): uint32 {
    design();
}

export function widen16(bits: NumericBits, domain: NumericDomain): NumericBits {
    design();
}

export function narrow16(bits: NumericBits, domain: NumericDomain): NumericBits {
    design();
}

export function floatBits(
    numerator: Wide,
    denominator: Wide,
    sticky: boolean,
    negative: boolean,
    domain: NumericDomain,
): NumericBits | null {
    design();
}

export function encodeLiteral(value: Literal, negative: boolean, domain: NumericDomain): NumericBits | null {
    design();
}

export function numberIn(source: SourceText, domain: NumericDomain): NumericBits | null {
    design();
}
