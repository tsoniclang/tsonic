import { digit } from "../../base/text/digits.js";
import { isLineBreak, type SourceCursor } from "../../source/cursor.js";
import { type owned, Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";
import { appendScalar, appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import { decimal, identifierPart, identifierStart } from "./characters.js";

const backquote: uint32 = 0x60;
const dollar: uint32 = 0x24;

function fixedHex(source: SourceText, cursor: mut<SourceCursor>, count: uint32): uint32 | null {
    let value: uint32 = 0;
    for (let position: uint32 = 0; position < count; position += 1) {
        const part = digit(source.scalarAt(cursor.position()));
        if (part === null) {
            return null;
        }
        cursor.read();
        value = value * 16 + part;
    }
    return value;
}

function unicode(source: SourceText, cursor: mut<SourceCursor>): uint32 | null {
    if (!source.hasScalar(cursor.position(), 0x7b)) {
        return fixedHex(source, cursor, 4);
    }
    cursor.read();
    const start = cursor.position();
    let value: uint32 = 0;
    while (true) {
        const scalar = source.scalarAt(cursor.position());
        if (scalar === null) {
            return null;
        }
        if (scalar === 0x7d) {
            if (cursor.position() === start) {
                return null;
            }
            cursor.read();
            return value;
        }
        const part = digit(scalar);
        if (part === null || value > 0x10fff) {
            return null;
        }
        cursor.read();
        value = value * 16 + part;
    }
}

function range(source: SourceText, start: uint32, end: uint32): string {
    const text = source.slice(start, end);
    if (text === null) {
        throw new Error("Invalid token range");
    }
    return text;
}

export function escapedName(source: SourceText, cursor: mut<SourceCursor>, start: uint32): string | null {
    let output = createText();
    const slash = cursor.position() - 1;
    appendText(output, range(source, start, slash));
    let initial = start === slash;
    while (true) {
        if (!source.hasScalar(cursor.position(), 0x75)) {
            return null;
        }
        cursor.read();
        const scalar = unicode(source, cursor);
        if (scalar === null || !(initial ? identifierStart(scalar) : identifierPart(scalar))) {
            return null;
        }
        appendScalar(output, scalar);
        initial = false;
        const begin = cursor.position();
        let next = source.scalarAt(begin);
        while (next !== null && identifierPart(next)) {
            cursor.read();
            next = source.scalarAt(cursor.position());
        }
        appendText(output, range(source, begin, cursor.position()));
        if (next === null || next !== 0x5c) {
            return finishText(output);
        }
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

function stringEscape(
    source: SourceText,
    cursor: mut<SourceCursor>,
    start: uint32,
    value: uint32,
    quote: uint32,
): uint32 | UnknownEscape | null {
    if (value === 0x22 || value === 0x27 || value === 0x5c) {
        return value;
    }
    if (quote === backquote && (value === backquote || value === dollar)) {
        return value;
    }
    if (value === 0x78) {
        return fixedHex(source, cursor, 2);
    }
    if (value === 0x75) {
        return unicode(source, cursor);
    }
    if (value === 0x6e) {
        return 10;
    }
    if (value === 0x72) {
        return 13;
    }
    if (value === 0x74) {
        return 9;
    }
    if (value === 0x62) {
        return 8;
    }
    if (value === 0x66) {
        return 12;
    }
    if (value === 0x76) {
        return 11;
    }
    if (value === 0x30) {
        return decimal(source.scalarAt(cursor.position())) ? null : 0;
    }
    if (decimal(value)) {
        return null;
    }
    return new UnknownEscape(start, cursor.position());
}

export class QuotedText {
    // Null if an escape is malformed.
    readonly value: string | null;
    // Whether an expression follows. Otherwise the text has ended.
    readonly open: boolean;

    constructor(value: owned<string | null>, open: boolean) {
        this.value = value;
        this.open = open;
    }
}

// Where a piece of plain text ended, and why: at a quote, a backslash, the beginning of an expression or a line break.
class Stop implements ImplicitlyCopyable {
    readonly scalar: uint32;
    readonly end: uint32;

    constructor(scalar: uint32, end: uint32) {
        this.scalar = scalar;
        this.end = end;
    }
}

// Null if the text does not end. A line feed already has its final spelling in a template.
function delimiter(source: SourceText, cursor: mut<SourceCursor>, quote: uint32): Stop | null {
    while (true) {
        const end = cursor.position();
        const current = source.scalarAt(end);
        if (current === null || (quote !== backquote && (current === 10 || current === 13))) {
            return null;
        }
        cursor.read();
        if (current === quote || current === 0x5c) {
            return new Stop(current, end);
        }
        if (quote === backquote && current !== 10 && isLineBreak(current)) {
            return new Stop(current, end);
        }
        if (quote === backquote && current === dollar && source.hasScalar(cursor.position(), 0x7b)) {
            cursor.read();
            return new Stop(dollar, end);
        }
    }
}

function lineFeed(source: SourceText, cursor: mut<SourceCursor>, first: uint32): void {
    if (first === 13 && source.hasScalar(cursor.position(), 10)) {
        cursor.read();
    }
}

// The decoded text up to now, and what is wrong with it.
class Decoding {
    private output: TextPieces;
    private malformed: boolean;
    private unsupported: UnknownEscape | null;
    // The first half of a pair that is written in two escapes.
    private high: uint32 | null;

    constructor() {
        this.output = createText();
        this.malformed = false;
        this.unsupported = null;
        this.high = null;
    }

    plain(this: mut<Decoding>, source: SourceText, begin: uint32, end: uint32): void {
        if (this.high !== null && end !== begin) {
            this.malformed = true;
        }
        if (!this.malformed) {
            appendText(this.output, range(source, begin, end));
        }
    }

    private add(this: mut<Decoding>, scalar: uint32): void {
        const high = this.high;
        if (high !== null) {
            if (scalar < 0xdc00 || scalar > 0xdfff) {
                this.malformed = true;
            } else {
                appendScalar(this.output, 0x10000 + (high - 0xd800) * 1024 + (scalar - 0xdc00));
            }
            this.high = null;
        } else if (scalar >= 0xd800 && scalar < 0xdc00) {
            this.high = scalar;
        } else if (scalar >= 0xdc00 && scalar <= 0xdfff) {
            this.malformed = true;
        } else {
            appendScalar(this.output, scalar);
        }
    }

    newLine(this: mut<Decoding>): void {
        if (this.high !== null) {
            this.malformed = true;
        }
        if (!this.malformed) {
            appendScalar(this.output, 10);
        }
    }

    // The escape behind the backslash at `slash`. False if there is none.
    escape(this: mut<Decoding>, source: SourceText, cursor: mut<SourceCursor>, slash: uint32, quote: uint32): boolean {
        const escape = cursor.read();
        if (escape === null) {
            return false;
        }
        if (isLineBreak(escape)) {
            lineFeed(source, cursor, escape);
            return true;
        }
        if (this.malformed) {
            return true;
        }
        const scalar = stringEscape(source, cursor, slash, escape, quote);
        if (scalar === null) {
            this.malformed = true;
        } else if (is<UnknownEscape>(scalar)) {
            this.unsupported = scalar;
            this.malformed = true;
        } else {
            this.add(scalar);
        }
        return true;
    }

    finish(this: mut<Decoding>, open: boolean): QuotedText | UnknownEscape {
        const unsupported = this.unsupported;
        if (unsupported !== null) {
            return unsupported;
        }
        return new QuotedText(this.malformed || this.high !== null ? null : finishText(this.output), open);
    }
}

// Goes over one piece of a template. Whether an expression follows.
export function passedText(source: SourceText, cursor: mut<SourceCursor>): boolean {
    while (true) {
        const stop = delimiter(source, cursor, backquote);
        if (stop === null) {
            return false;
        }
        if (stop.scalar === 0x5c) {
            cursor.read();
        } else if (stop.scalar === backquote || stop.scalar === dollar) {
            return stop.scalar === dollar;
        }
    }
}

// Reads on behind a quote, or behind the end of an expression in a template. Null if the text does not end.
export function quotedText(
    source: SourceText,
    cursor: mut<SourceCursor>,
    quote: uint32,
): QuotedText | UnknownEscape | null {
    let begin = cursor.position();
    let decoding = new Decoding();
    while (true) {
        const stop = delimiter(source, cursor, quote);
        if (stop === null) {
            return null;
        }
        decoding.plain(source, begin, stop.end);
        if (stop.scalar === quote || stop.scalar === dollar) {
            return decoding.finish(stop.scalar === dollar);
        }
        if (stop.scalar !== 0x5c) {
            lineFeed(source, cursor, stop.scalar);
            decoding.newLine();
        } else if (!decoding.escape(source, cursor, stop.end, quote)) {
            return null;
        }
        begin = cursor.position();
    }
}
