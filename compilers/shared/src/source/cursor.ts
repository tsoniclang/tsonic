import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { type SourceText, unitWidth, width8 } from "../platform/text.js";
import type { Units } from "../base/text/units.js";
import { BeyondScan, Lines, type LineLookup } from "./position.js";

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

export function isLineBreak(scalar: uint32): boolean {
    return scalar === 10 || scalar === 13 || scalar === 0x2028 || scalar === 0x2029;
}

export class SourceCursor {
    private units: uint32;
    private bytes: uint32;
    private lines: Lines;
    private readonly source: SourceText;

    constructor(source: SourceText) {
        this.source = source;
        this.units = 0;
        this.bytes = 0;
        this.lines = new Lines();
    }

    position(): uint32 {
        return this.units;
    }

    mark(): CursorMark {
        return new CursorMark(this.units, this.bytes, this.lines.count());
    }

    restore(this: mut<SourceCursor>, mark: CursorMark): void {
        this.lines.truncate(mark.lines);
        this.units = mark.units;
        this.bytes = mark.bytes;
    }

    read(this: mut<SourceCursor>): uint32 | null {
        const scalar = this.source.scalarAt(this.units);
        if (scalar === null) {
            return null;
        }
        this.units += unitWidth(scalar);
        this.bytes += width8(scalar);
        // Record CRLF once, after the LF.
        if (isLineBreak(scalar) && (scalar !== 13 || !this.source.hasScalar(this.units, 10))) {
            this.lines.begin(this.units);
        }
        return scalar;
    }

    lineAt(offset: uint32): LineLookup {
        if (offset > this.units) {
            return new BeyondScan(this.units);
        }
        return this.lines.at(offset);
    }

    outsideLines(units: Units): Lines {
        return this.lines.outside(units);
    }
}
