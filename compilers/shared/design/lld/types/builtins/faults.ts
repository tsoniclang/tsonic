/** [lld]
 * Owns: Whether a numeric operation can fail, given what is known about its operands
 * Excludes: Computing the result
 */

import { design } from "../../design.js";
import type { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import type { uint32 } from "../../platform/core.js";
import type { NumericConversion, NumericOperation } from "../domains/operators.js";

export function isMinimum(domain: NumericDomain, bits: NumericBits): boolean {
    design();
}

export function shiftWidth(operation: NumericOperation): uint32 | null {
    design();
}

/** [lld] Refine arithmeticFault by the known divisor or count. Never classify the operator a second time. */
export function arithmeticFails(operation: NumericOperation, right: NumericBits | null): boolean {
    design();
}

export function conversionFails(conversion: NumericConversion, operand: NumericBits | null): boolean {
    design();
}
