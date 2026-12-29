import { base, digit } from "../../base/text/digits.js";
import { Error, move, type mut, type uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";
import {
    addWide,
    appendDigit,
    compareWide,
    lowWord,
    multiplyWide,
    shiftLeftWide,
    subtractWide,
    type Wide,
    wideLength,
    wideWord,
} from "../../platform/wide.js";

const decimalPrecision: uint32 = 800;
const scaleLimit: uint32 = 1200;

export class Literal {
    readonly floating: boolean;
    numerator: Wide;
    denominator: Wide;
    sticky: boolean;

    constructor(floating: boolean) {
        this.floating = floating;
        this.numerator = wideWord(0);
        this.denominator = wideWord(1);
        this.sticky = false;
    }

    static one(): Literal {
        let value = new Literal(false);
        value.numerator = wideWord(1);
        return move(value);
    }
}

function readDigit(scalar: uint32): uint32 {
    const value = digit(scalar);
    if (value === null) {
        throw new Error("Invalid digit in accepted numeric token");
    }
    return value;
}

function integer(value: mut<Literal>, source: SourceText, begin: uint32, end: uint32): boolean {
    let start = begin;
    const radix: uint32 = source.hasScalar(start, 0x30) && start + 1 < end ? base(source.scalarAt(start + 1)) : 10;
    if (radix !== 10) {
        start += 2;
    }
    const maximum = shiftLeftWide(wideWord(1), 1024);
    for (let offset = start; offset < end; offset += 1) {
        const scalar = source.scalarAt(offset);
        if (scalar === null) {
            throw new Error("Missing integer digit");
        }
        if (scalar === 0x5f) {
            continue;
        }
        appendDigit(value.numerator, radix, readDigit(scalar));
        if (compareWide(value.numerator, maximum) >= 0) {
            return false;
        }
    }
    return true;
}

export function powerOfTen(power: uint32): Wide {
    if (power === 0) {
        return wideWord(1);
    }
    let exponent = power;
    let factor = wideWord(10);
    let result = wideWord(1);
    while (exponent > 1) {
        if ((exponent & 1) !== 0) {
            result = multiplyWide(result, factor);
        }
        exponent = exponent >> 1;
        factor = multiplyWide(factor, factor);
    }
    return multiplyWide(result, factor);
}

export function readLiteral(value: mut<Literal>, source: SourceText, begin: uint32, end: uint32): boolean {
    if (!value.floating) {
        return integer(value, source, begin, end);
    }
    let precision: uint32 = 0;
    let discarded: uint32 = 0;
    let fraction: uint32 = 0;
    let point = false;
    let position = begin;
    while (position < end) {
        const scalar = source.scalarAt(position);
        if (scalar === null) {
            throw new Error("Missing decimal digit");
        }
        position += 1;
        if (scalar === 0x65 || scalar === 0x45) {
            break;
        }
        if (scalar === 0x5f) {
            continue;
        }
        if (scalar === 0x2e) {
            point = true;
            continue;
        }
        if (point) {
            fraction += 1;
        }
        const part = readDigit(scalar);
        if (precision === 0 && part === 0) {
            continue;
        }
        if (precision < decimalPrecision) {
            appendDigit(value.numerator, 10, part);
            precision += 1;
        } else {
            discarded += 1;
            if (part !== 0) {
                value.sticky = true;
            }
        }
    }
    if (precision === 0) {
        return true;
    }
    let up = wideWord(discarded);
    let down = wideWord(fraction);
    if (position < end) {
        const sign = source.scalarAt(position);
        if (sign === null) {
            throw new Error("Missing exponent");
        }
        if (sign === 0x2b || sign === 0x2d) {
            position += 1;
        }
        let exponent = wideWord(0);
        const saturation = shiftLeftWide(wideWord(1), 33);
        while (position < end && compareWide(exponent, saturation) < 0) {
            const scalar = source.scalarAt(position);
            if (scalar === null) {
                throw new Error("Missing exponent digit");
            }
            if (scalar !== 0x5f) {
                appendDigit(exponent, 10, readDigit(scalar));
            }
            position += 1;
        }
        if (sign === 0x2d) {
            down = addWide(down, exponent);
        } else {
            up = addWide(up, exponent);
        }
    }
    const order = compareWide(up, down);
    if (order === 0) {
        return true;
    }
    const scale = order > 0 ? subtractWide(up, down) : subtractWide(down, up);
    if (compareWide(scale, wideWord(scaleLimit)) > 0) {
        if (order > 0) {
            return false;
        }
        value.numerator = wideWord(0);
        value.sticky = true;
        return true;
    }
    if (order > 0) {
        value.numerator = multiplyWide(value.numerator, powerOfTen(lowWord(scale)));
    } else {
        value.denominator = powerOfTen(lowWord(scale));
    }
    return true;
}

export function positiveWord(value: Literal): uint32 | null {
    if (value.floating || wideLength(value.numerator) > 32) {
        return null;
    }
    const word = lowWord(value.numerator);
    return word === 0 ? null : word;
}
