/** [lld]
 * Owns: Pack and unpack the two words of a floating-point value
 * Does not: Reinterpreting machine bits
 */

import { design } from "../../design.js";
import { NumericBits } from "./bits.js";

export class FloatCodec {}

export function createFloatCodec(): FloatCodec {
    design();
}

export function packFloat(_codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits {
    design();
}

export function unpackFloat(_codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64 {
    design();
}
