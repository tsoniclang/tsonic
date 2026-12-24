import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { scalarAt } from "../platform/strings.js";
import { unitWidth, width16 } from "../platform/text.js";
import { Uint32Vector } from "./uint32-vector.js";

// A place in a text outside of the compiler, in units of UTF-16.
export class Extent implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        this.start = start;
        this.end = end;
    }
}

// The offsets of one text, which count units of the platform inside of the compiler and units of UTF-16 outside. If the
// platform has UTF-16, the text is not read, and every offset stays as it is.
export class Units {
    // The beginning of the text, then the place behind each character whose two widths differ.
    private inner: Uint32Vector;
    private outer: Uint32Vector;

    constructor(text: string) {
        this.inner = new Uint32Vector(0xffff_ffff);
        this.outer = new Uint32Vector(0xffff_ffff);
        const first: uint32 = 0x80;
        if (unitWidth(first) !== width16(first)) this.read(text);
    }

    private read(this: mut<Units>, text: string): void {
        let inner: uint32 = 0;
        let outer: uint32 = 0;
        this.inner.append(inner);
        this.outer.append(outer);
        while (true) {
            const scalar = scalarAt(text, inner);
            if (scalar === null) return;
            const width = unitWidth(scalar);
            const other = width16(scalar);
            inner += width;
            outer += other;
            if (width === other) continue;
            this.inner.append(inner);
            this.outer.append(outer);
        }
    }

    outside(offset: uint32): uint32 {
        if (this.inner.count() === 0) return offset;
        const row = this.inner.last(offset);
        return this.outer.at(row) + (offset - this.inner.at(row));
    }

    // No character begins at the result if none begins at the offset.
    inside(offset: uint32): uint32 {
        if (this.outer.count() === 0) return offset;
        const row = this.outer.last(offset);
        return this.inner.at(row) + (offset - this.outer.at(row));
    }

    extent(start: uint32, end: uint32): Extent { return new Extent(this.outside(start), this.outside(end)); }
}
