/** [lld]
 * Owns: Exact signed arithmetic using a normalized magnitude of 32-bit words
 * Does not: Selecting numeric conversions
 */

import { design } from "../../design.js";
import { NumericBits } from "./bits.js";

export class Wide {
    words: uint32[];
    readonly negative: boolean;

    constructor(words: owned<uint32[]>, negative: boolean) {
        design();
    }
}

export function wideWord(value: uint32): Wide {
    design();
}

export function wideInteger(bits: NumericBits): Wide {
    design();
}

export function lowWord(value: Wide): uint32 {
    design();
}

export function wideBits(value: Wide): NumericBits {
    design();
}

export function wideLength(value: Wide): uint32 {
    design();
}

export function truncateWide(value: float64): Wide | null {
    design();
}

export function appendDigit(target: mut<Wide>, base: uint32, digit: uint32): void {
    design();
}

export function compareWide(left: Wide, right: Wide): int32 {
    design();
}

export function addWide(left: Wide, right: Wide): Wide {
    design();
}
export function subtractWide(left: Wide, right: Wide): Wide {
    design();
}
export function negateWide(value: Wide): Wide {
    design();
}
export function invertWide(value: Wide): Wide {
    design();
}

export function multiplyWide(left: Wide, right: Wide): Wide {
    design();
}

export function shiftLeftWide(value: Wide, count: uint32): Wide {
    design();
}

export function shiftRightWide(value: Wide, count: uint32): Wide {
    design();
}

export function quotientWide(left: Wide, right: Wide): Wide {
    design();
}
export function remainderWide(left: Wide, right: Wide): Wide {
    design();
}

export function andWide(left: Wide, right: Wide): Wide {
    design();
}
export function orWide(left: Wide, right: Wide): Wide {
    design();
}
export function xorWide(left: Wide, right: Wide): Wide {
    design();
}

export function unsignedWide(value: Wide, width: uint32): Wide {
    design();
}

export function signedWide(value: Wide, width: uint32): Wide {
    design();
}
