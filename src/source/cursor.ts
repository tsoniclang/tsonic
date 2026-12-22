import { is, isUint32, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { fits } from "../base/range.js";
import { BeyondScan, Position, type LineLookup } from "./position.js";

export class CursorMark implements ImplicitlyCopyable {
    readonly units: uint32;
    readonly bytes: uint32;
    readonly lines: uint32;

    constructor(units: uint32, bytes: uint32, lines: uint32) {
        this.units = units;
        this.bytes = bytes;
        this.lines = lines;
    }
}

function byteWidth(scalar: uint32): uint32 {
    if (scalar < 0x80) return 1;
    if (scalar < 0x800) return 2;
    if (scalar < 0x10000) return 3;
    return 4;
}

export class SourceCursor {
    private units: uint32;
    private bytes: uint32;
    private starts: Uint32Vector;
    private readonly source: SourceText;

    constructor(source: SourceText) {
        this.source = source;
        this.units = 0;
        this.bytes = 0;
        this.starts = new Uint32Vector(0xffff_ffff);
        this.starts.append(0);
    }

    position(): uint32 { return this.units; }
    bytePosition(): uint32 { return this.bytes; }

    mark(): CursorMark {
        return new CursorMark(this.units, this.bytes, this.starts.count());
    }

    restore(this: mut<SourceCursor>, mark: CursorMark): void {
        this.starts.truncate(mark.lines);
        this.units = mark.units;
        this.bytes = mark.bytes;
    }

    read(this: mut<SourceCursor>): uint32 | null {
        const scalar = this.source.scalarAt(this.units);
        if (scalar === null) return null;
        const width: uint32 = scalar < 0x10000 ? 1 : 2;
        this.units += width;
        this.bytes += byteWidth(scalar);
        // Record CRLF once, after the LF. Diagnostic offsets count UTF-16 units.
        if (scalar === 10 || scalar === 0x2028 || scalar === 0x2029
            || (scalar === 13 && !this.source.hasScalar(this.units, 10))) {
            this.starts.append(this.units);
        }
        return scalar;
    }

    lineAt(offset: uint32): LineLookup {
        if (!isUint32(offset) || !fits(offset, 0, this.units)) return new BeyondScan(this.units);
        let first: uint32 = 0;
        let end = this.starts.count();
        while (end - first > 1) {
            const width = end - first;
            const middle = first + (width - width % 2) / 2;
            if (this.starts.at(middle) <= offset) first = middle;
            else end = middle;
        }
        return new Position(first, offset - this.starts.at(first));
    }

    columnAt(offset: uint32): uint32 | null {
        const point = this.lineAt(offset);
        return is<Position>(point) ? point.column : null;
    }
}
