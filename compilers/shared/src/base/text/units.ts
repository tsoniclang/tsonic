import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt, unitLength } from "../../platform/strings.js";
import { unitWidth, usesUtf16, width8, width16 } from "../../platform/text.js";
import { Uint32Vector } from "../identity/uint32-vector.js";

// A place in a text outside of the compiler, in units of UTF-16.
export class Extent implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        this.start = start;
        this.end = end;
    }
}

// The beginning of a text, then the place behind each character whose two widths differ.
class Rows {
    private inner: Uint32Vector;
    private outer: Uint32Vector;

    constructor(text: string) {
        this.inner = new Uint32Vector(0xffff_ffff);
        this.outer = new Uint32Vector(0xffff_ffff);
        this.fill(text);
    }

    private fill(this: mut<Rows>, text: string): void {
        let inner: uint32 = 0;
        let outer: uint32 = 0;
        this.inner.append(inner);
        this.outer.append(outer);
        while (true) {
            const scalar = scalarAt(text, inner);
            if (scalar === null) {
                return;
            }
            const width = unitWidth(scalar);
            const other = width16(scalar);
            inner += width;
            outer += other;
            if (width === other) {
                continue;
            }
            this.inner.append(inner);
            this.outer.append(outer);
        }
    }

    outside(offset: uint32): uint32 {
        const row = this.inner.last(offset);
        return this.outer.at(row) + (offset - this.inner.at(row));
    }
}

// The offsets of one text, which count units of the platform inside of the compiler and units of UTF-16 outside.
export class Units {
    // Null if both are the same. The text is not read then.
    private readonly rows: Rows | null;

    constructor(text: string) {
        this.rows = usesUtf16() ? null : new Rows(text);
    }

    outside(offset: uint32): uint32 {
        const rows: borrow<Rows | null> = this.rows;
        return rows === null ? offset : rows.outside(offset);
    }

    extent(start: uint32, end: uint32): Extent {
        return new Extent(this.outside(start), this.outside(end));
    }
}

// One place without rows for its text.
export class Converted implements ImplicitlyCopyable {
    // Null if no character begins there and the text does not end there.
    readonly offset: uint32 | null;
    // The units of the text that were looked at for it.
    readonly read: uint32;

    constructor(offset: uint32 | null, read: uint32) {
        this.offset = offset;
        this.read = read;
    }
}

function unchanged(text: string, offset: uint32): Converted {
    return new Converted(offset === unitLength(text) || scalarAt(text, offset) !== null ? offset : null, 0);
}

// The first place in a text that does not come before one of two offsets, in both units.
class Walk {
    readonly inner: uint32;
    readonly outer: uint32;

    constructor(text: string, inside: uint32, outside: uint32, utf16: boolean) {
        let inner: uint32 = 0;
        let outer: uint32 = 0;
        while (inner < inside && outer < outside) {
            const scalar = scalarAt(text, inner);
            if (scalar === null) {
                break;
            }
            inner += unitWidth(scalar);
            outer += utf16 ? width16(scalar) : width8(scalar);
        }
        this.inner = inner;
        this.outer = outer;
    }
}

export function toOutside(text: string, offset: uint32, utf16: boolean): Converted {
    if (usesUtf16() === utf16) {
        return unchanged(text, offset);
    }
    const end = new Walk(text, offset, 0xffff_ffff, utf16);
    return new Converted(end.inner === offset ? end.outer : null, end.inner);
}

export function toInside(text: string, offset: uint32, utf16: boolean): Converted {
    if (usesUtf16() === utf16) {
        return unchanged(text, offset);
    }
    const end = new Walk(text, 0xffff_ffff, offset, utf16);
    return new Converted(end.outer === offset ? end.inner : null, end.inner);
}
