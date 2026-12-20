import { digit } from "../model/digits.js";
import type { SourceCursor } from "../model/source.js";
import type { mut, uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { TextPieces } from "../platform/unicode.js";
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
    if (source.scalarAt(cursor.position()) !== 0x7b) return fixedHex(source, cursor, 4);
    cursor.read();
    const start = cursor.position();
    let value: uint32 = 0;
    while (true) {
        const scalar = source.scalarAt(cursor.position());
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
    const output = new TextPieces();
    const slash = cursor.position() - 1;
    output.append(range(source, start, slash));
    let initial = start === slash;
    while (true) {
        if (source.scalarAt(cursor.position()) !== 0x75) return null;
        cursor.read();
        const scalar = unicode(source, cursor);
        if (scalar === null || !(initial ? identifierStart(scalar) : identifierPart(scalar))) return null;
        output.appendScalar(scalar);
        initial = false;
        const begin = cursor.position();
        let next = source.scalarAt(begin);
        while (next !== null && identifierPart(next)) {
            cursor.read();
            next = source.scalarAt(cursor.position());
        }
        output.append(range(source, begin, cursor.position()));
        if (next !== 0x5c) return output.finish();
        cursor.read();
    }
}

function stringEscape(source: SourceText, cursor: mut<SourceCursor>, value: uint32): uint32 | null {
    switch (value) {
        case 0x78: return fixedHex(source, cursor, 2);
        case 0x75: return unicode(source, cursor);
        case 0x6e: return 10;
        case 0x72: return 13;
        case 0x74: return 9;
        case 0x62: return 8;
        case 0x66: return 12;
        case 0x76: return 11;
        case 0x30: return decimal(source.scalarAt(cursor.position())) ? null : 0;
        default: return decimal(value) ? null : value;
    }
}

export class QuotedText {
    private readonly source: SourceText;
    private readonly quote: uint32;
    private result: string | null = null;

    constructor(source: SourceText, quote: uint32) {
        this.source = source;
        this.quote = quote;
    }

    value(): string {
        if (this.result === null) throw new Error("No string value");
        return this.result;
    }

    read(this: mut<QuotedText>, cursor: mut<SourceCursor>): "SYN09" | "SYN10" | null {
        let begin = cursor.position();
        let output: TextPieces | null = null;
        let malformed = false;
        let high: uint32 | null = null;
        while (true) {
            const position = cursor.position();
            const current = this.source.scalarAt(position);
            if (current === null || current === 10 || current === 13) return "SYN09";
            cursor.read();
            if (current === this.quote) {
                if (malformed || high !== null) return "SYN10";
                const tail = range(this.source, begin, position);
                if (output === null) this.result = tail;
                else {
                    output.append(tail);
                    this.result = output.finish();
                }
                return null;
            }
            if (current !== 0x5c) {
                if (high !== null) malformed = true;
                continue;
            }
            if (output === null) output = new TextPieces();
            if (!malformed) output.append(range(this.source, begin, position));
            const escape = cursor.read();
            if (escape === null) return "SYN09";
            if (escape === 10 || escape === 13 || escape === 0x2028 || escape === 0x2029) {
                if (escape === 13 && this.source.scalarAt(cursor.position()) === 10) cursor.read();
            } else if (!malformed) {
                const scalar = stringEscape(this.source, cursor, escape);
                if (scalar === null) malformed = true;
                else if (high !== null) {
                    if (scalar < 0xdc00 || scalar > 0xdfff) malformed = true;
                    else output.appendScalar(0x10000 + (high - 0xd800) * 1024 + (scalar - 0xdc00));
                    high = null;
                } else if (scalar >= 0xd800 && scalar < 0xdc00) high = scalar;
                else if (scalar >= 0xdc00 && scalar <= 0xdfff) malformed = true;
                else output.appendScalar(scalar);
            }
            begin = cursor.position();
        }
    }
}
