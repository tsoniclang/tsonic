/** [lld]
 * Data and work: Read the unsigned magnitude, radix and signed exponent
 * Excludes: choosing an expected type
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";
import { type Wide } from "../../platform/wide.js";

export class Literal {
    readonly floating: boolean;
    numerator: Wide;
    denominator: Wide;
    sticky: boolean;

    constructor(floating: boolean) {
        design();
    }

    static one(): Literal {
        design();
    }
}

export function powerOfTen(power: uint32): Wide {
    design();
}

export function readLiteral(value: mut<Literal>, source: SourceText, begin: uint32, end: uint32): boolean {
    design();
}

export function positiveWord(value: Literal): uint32 | null {
    design();
}
