import { base, digit } from "../model/digits.js";
import type { Span } from "../model/span.js";
import type { uint32 } from "../platform/core.js";
import { Magnitude } from "../platform/magnitude.js";
import type { SourceText } from "../platform/text.js";

const zero = Magnitude.of(0);
const one = Magnitude.of(1);
const decimalPrecision = 800;
const scaleLimit = Magnitude.of(1200);

export class Literal {
    readonly form: "Integer" | "Float";
    readonly numerator: Magnitude;
    readonly denominator: Magnitude;
    readonly sticky: boolean;

    constructor(form: "Integer" | "Float", numerator: Magnitude, denominator: Magnitude, sticky: boolean) {
        this.form = form;
        this.numerator = numerator;
        this.denominator = denominator;
        this.sticky = sticky;
    }

    defaultDomain(): "Int32" | "Float64" { return this.form === "Integer" ? "Int32" : "Float64"; }
}

function readDigit(source: SourceText, position: uint32): uint32 {
    const value = digit(source.scalarAt(position));
    if (value === null) throw new Error("Invalid digit in accepted numeric token");
    return value;
}

function integer(source: SourceText, span: Span): Literal | null {
    let start = span.start();
    const radix = source.scalarAt(start) === 0x30 && start + 1 < span.end() ? base(source.scalarAt(start + 1)) : 10;
    if (radix !== 10) start += 2;
    let magnitude = zero;
    const maximum = one.shift(1024);
    for (let offset = start; offset < span.end(); offset += 1) {
        if (source.scalarAt(offset) === 0x5f) continue;
        magnitude = magnitude.append(radix, readDigit(source, offset));
        if (magnitude.compare(maximum) >= 0) return null;
    }
    return new Literal("Integer", magnitude, one, false);
}

function powerOfTen(power: uint32): Magnitude {
    let exponent = power;
    let factor = Magnitude.of(10);
    let result = one;
    while (exponent !== 0) {
        if ((exponent & 1) !== 0) result = result.multiply(factor);
        exponent = exponent >> 1;
        if (exponent !== 0) factor = factor.multiply(factor);
    }
    return result;
}

function decimal(source: SourceText, span: Span): Literal | null {
    let magnitude = zero;
    let precision: uint32 = 0;
    let discarded: uint32 = 0;
    let fraction: uint32 = 0;
    let point = false;
    let sticky = false;
    let position = span.start();
    while (position < span.end()) {
        const scalar = source.scalarAt(position);
        position += 1;
        if (scalar === 0x65 || scalar === 0x45) break;
        if (scalar === 0x5f) continue;
        if (scalar === 0x2e) {
            point = true;
            continue;
        }
        if (point) fraction += 1;
        const part = readDigit(source, position - 1);
        if (precision === 0 && part === 0) continue;
        if (precision < decimalPrecision) {
            magnitude = magnitude.append(10, part);
            precision += 1;
        } else {
            discarded += 1;
            if (part !== 0) sticky = true;
        }
    }
    if (precision === 0) return new Literal("Float", zero, one, false);
    let up = Magnitude.of(discarded);
    let down = Magnitude.of(fraction);
    if (position < span.end()) {
        const sign = source.scalarAt(position);
        if (sign === 0x2b || sign === 0x2d) position += 1;
        let exponent = zero;
        const saturation = one.shift(33);
        while (position < span.end() && exponent.compare(saturation) < 0) {
            if (source.scalarAt(position) !== 0x5f) exponent = exponent.append(10, readDigit(source, position));
            position += 1;
        }
        if (sign === 0x2d) down = down.add(exponent);
        else up = up.add(exponent);
    }
    if (up.compare(down) >= 0) {
        const scale = up.subtract(down);
        if (scale.compare(scaleLimit) > 0) return null;
        return new Literal("Float", magnitude.multiply(powerOfTen(scale.low())), one, sticky);
    }
    const scale = down.subtract(up);
    if (scale.compare(scaleLimit) > 0) return new Literal("Float", zero, one, true);
    return new Literal("Float", magnitude, powerOfTen(scale.low()), sticky);
}

export function readLiteral(source: SourceText, span: Span, form: "Integer" | "Float"): Literal | null {
    return form === "Integer" ? integer(source, span) : decimal(source, span);
}
