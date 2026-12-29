import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt } from "../../platform/strings.js";
import { unitWidth, usesUtf16, width16 } from "../../platform/text.js";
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
