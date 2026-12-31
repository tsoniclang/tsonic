import type { SourceText } from "../../platform/text.js";
import type { mut, uint32 } from "../../platform/core.js";
import { appendScalar, appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";

export function digit(scalar: uint32 | null): uint32 | null {
    if (scalar === null) {
        return null;
    }
    if (scalar >= 0x30 && scalar <= 0x39) {
        return scalar - 0x30;
    }
    if (scalar >= 0x41 && scalar <= 0x46) {
        return scalar - 0x41 + 10;
    }
    if (scalar >= 0x61 && scalar <= 0x66) {
        return scalar - 0x61 + 10;
    }
    return null;
}

export function base(prefix: uint32 | null): uint32 {
    if (prefix === null) {
        return 10;
    }
    if (prefix === 0x78 || prefix === 0x58) {
        return 16;
    }
    if (prefix === 0x6f || prefix === 0x4f) {
        return 8;
    }
    if (prefix === 0x62 || prefix === 0x42) {
        return 2;
    }
    return 10;
}

const digitZero: uint32 = 0x30;

// The number in decimal digits.
export function appendNumber(output: mut<TextPieces>, value: uint32): void {
    let scale: uint32 = 1;
    while ((value - (value % scale)) / scale >= 10) {
        scale *= 10;
    }
    let left = value;
    while (true) {
        const rest = left % scale;
        appendScalar(output, digitZero + (left - rest) / scale);
        if (scale === 1) {
            return;
        }
        left = rest;
        scale = scale / 10;
    }
}

export function numberedName(stem: string, number: uint32): string {
    let text = createText();
    appendText(text, stem);
    appendScalar(text, 95);
    appendNumber(text, number);
    return finishText(text);
}

function decimals(source: SourceText, begin: uint32): uint32 {
    let position = begin;
    while (true) {
        const scalar = source.scalarAt(position);
        if (scalar === null || scalar < digitZero || scalar > digitZero + 9) {
            return position;
        }
        position += 1;
    }
}

// The end of a number that begins with a digit, or null.
export function numberEnd(source: SourceText, begin: uint32, real: boolean): uint32 | null {
    let position = decimals(source, begin);
    if (position === begin) {
        return null;
    }
    if (real && source.hasScalar(position, 0x2e)) {
        const next = decimals(source, position + 1);
        if (next === position + 1) {
            return null;
        }
        position = next;
    }
    if (real && (source.hasScalar(position, 0x65) || source.hasScalar(position, 0x45))) {
        position += 1;
        if (source.hasScalar(position, 0x2b) || source.hasScalar(position, 0x2d)) {
            position += 1;
        }
        const next = decimals(source, position);
        if (next === position) {
            return null;
        }
        position = next;
    }
    return position;
}
