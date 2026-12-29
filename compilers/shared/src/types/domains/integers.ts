import type { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import { move, type owned } from "../../platform/core.js";
import { appendScalar, appendText, createText, finishText } from "../../platform/unicode.js";
import {
    compareWide,
    lowWord,
    negateWide,
    quotientWide,
    remainderWide,
    signedWide,
    type Wide,
    wideInteger,
    wideLength,
    wideWord,
} from "../../platform/wide.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { signedInteger, widthOf } from "./numbers.js";

// The decimal digits, the last one first.
export function digitsOf(value: owned<Wide>): Uint32Vector {
    let digits = new Uint32Vector(0xffff_ffff);
    let rest = move(value);
    const ten = wideWord(10);
    while (wideLength(rest) !== 0) {
        digits.append(lowWord(remainderWide(rest, ten)));
        rest = quotientWide(rest, ten);
    }
    if (digits.count() === 0) {
        digits.append(0);
    }
    return move(digits);
}

export function whole(bits: NumericBits, domain: NumericDomain): string {
    let output = createText();
    let value = wideInteger(bits);
    if (signedInteger(domain)) {
        value = signedWide(value, widthOf(domain));
        if (compareWide(value, wideWord(0)) < 0) {
            appendText(output, "-");
            value = negateWide(value);
        }
    }
    const digits = digitsOf(move(value));
    for (let left = digits.count(); left > 0; left -= 1) {
        appendScalar(output, 0x30 + digits.at(left - 1));
    }
    return finishText(output);
}
