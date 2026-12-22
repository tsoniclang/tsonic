import { digit } from "../base/digits.js";
import type { SourceCursor } from "../source/cursor.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { appendScalar, appendText, createText, finishText } from "../platform/unicode.js";
import { decimal, identifierPart, identifierStart } from "./characters.js";

function fixedHex(source: SourceText, cursor: mut<SourceCursor>, count: uint32): uint32 | null {
    let value: uint32 = 0;
    for (let position: uint32 = 0; position < count; position += 1) {
        const part = digit(source.scalarAt(cursor.position()));
        if (part === null) return null;
        cursor.read();
        value = value * 16 + part;
    }
    return value;
}

function unicode(source: SourceText, cursor: mut<SourceCursor>): uint32 | null {
    if (!source.hasScalar(cursor.position(), 0x7b)) return fixedHex(source, cursor, 4);
    cursor.read();
    const start = cursor.position();
    let value: uint32 = 0;
    while (true) {
        const scalar = source.scalarAt(cursor.position());
        if (scalar === null) return null;
        if (scalar === 0x7d) {
            if (cursor.position() === start) return null;
            cursor.read();
            return value;
        }
        const part = digit(scalar);
        if (part === null || value > 0x10fff) return null;
        cursor.read();
        value = value * 16 + part;
    }
}

function range(source: SourceText, start: uint32, end: uint32): string {
    const text = source.slice(start, end);
    if (text === null) throw new Error("Invalid token range");
    return text;
}

export function escapedName(source: SourceText, cursor: mut<SourceCursor>, start: uint32): string | null {
    let output = createText();
    const slash = cursor.position() - 1;
    appendText(output, range(source, start, slash));
    let initial = start === slash;
    while (true) {
        if (!source.hasScalar(cursor.position(), 0x75)) return null;
        cursor.read();
        const scalar = unicode(source, cursor);
        if (scalar === null || !(initial ? identifierStart(scalar) : identifierPart(scalar))) return null;
        appendScalar(output, scalar);
        initial = false;
        const begin = cursor.position();
        let next = source.scalarAt(begin);
        while (next !== null && identifierPart(next)) {
            cursor.read();
            next = source.scalarAt(cursor.position());
        }
        appendText(output, range(source, begin, cursor.position()));
        if (next === null || next !== 0x5c) return finishText(output);
        cursor.read();
    }
}

export class UnknownEscape implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        this.start = start;
        this.end = end;
    }
}

function stringEscape(source: SourceText, cursor: mut<SourceCursor>, start: uint32,
    value: uint32): uint32 | UnknownEscape | null {
    if (value === 0x22 || value === 0x27 || value === 0x5c) return value;
    if (value === 0x78) return fixedHex(source, cursor, 2);
    if (value === 0x75) return unicode(source, cursor);
    if (value === 0x6e) return 10;
    if (value === 0x72) return 13;
    if (value === 0x74) return 9;
    if (value === 0x62) return 8;
    if (value === 0x66) return 12;
    if (value === 0x76) return 11;
    if (value === 0x30) return decimal(source.scalarAt(cursor.position())) ? null : 0;
    if (decimal(value)) return null;
    return new UnknownEscape(start, cursor.position());
}

export class QuotedText {
    readonly value: string | null;

    constructor(value: string | null) {
        this.value = value;
    }
}

function delimiter(source: SourceText, cursor: mut<SourceCursor>, quote: uint32): uint32 | null {
    while (true) {
        const current = source.scalarAt(cursor.position());
        if (current === null || current === 10 || current === 13) return null;
        cursor.read();
        if (current === quote || current === 0x5c) return current;
    }
}

export function quotedText(source: SourceText, cursor: mut<SourceCursor>, quote: uint32): QuotedText | UnknownEscape | null {
    let begin = cursor.position();
    const first = delimiter(source, cursor, quote);
    if (first === null) return null;
    if (first === quote) return new QuotedText(range(source, begin, cursor.position() - 1));

    let output = createText();
    let malformed = false;
    let unsupported: UnknownEscape | null = null;
    let high: uint32 | null = null;
    while (true) {
        const slash = cursor.position() - 1;
        if (!malformed) appendText(output, range(source, begin, slash));
        const escape = cursor.read();
        if (escape === null) return null;
        if (escape === 10 || escape === 13 || escape === 0x2028 || escape === 0x2029) {
            if (escape === 13 && source.hasScalar(cursor.position(), 10)) cursor.read();
        } else if (!malformed) {
            const scalar = stringEscape(source, cursor, slash, escape);
            if (scalar === null) malformed = true;
            else if (is<UnknownEscape>(scalar)) {
                unsupported = scalar;
                malformed = true;
            } else if (high !== null) {
                if (scalar < 0xdc00 || scalar > 0xdfff) malformed = true;
                else appendScalar(output, 0x10000 + (high - 0xd800) * 1024 + (scalar - 0xdc00));
                high = null;
            } else if (scalar >= 0xd800 && scalar < 0xdc00) high = scalar;
            else if (scalar >= 0xdc00 && scalar <= 0xdfff) malformed = true;
            else appendScalar(output, scalar);
        }
        begin = cursor.position();
        const next = delimiter(source, cursor, quote);
        if (next === null) return null;
        const end = cursor.position() - 1;
        if (high !== null && end !== begin) malformed = true;
        if (next === quote) {
            if (unsupported !== null) return unsupported;
            if (malformed || high !== null) return new QuotedText(null);
            appendText(output, range(source, begin, end));
            return new QuotedText(finishText(output));
        }
    }
}
