import { Error, isUint32, type mut, type uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { fits } from "./range.js";

export class LineLookup {
    private readonly present: boolean;
    private readonly payload: uint32;

    private constructor(present: boolean, payload: uint32) {
        this.present = present;
        this.payload = payload;
    }

    static found(ordinal: uint32): LineLookup {
        return new LineLookup(true, ordinal);
    }

    static beyond(scannedLength: uint32): LineLookup {
        return new LineLookup(false, scannedLength);
    }

    ordinal(): uint32 | null {
        return this.present ? this.payload : null;
    }

    scannedLimit(): uint32 | null {
        return this.present ? null : this.payload;
    }
}

function byteWidth(scalar: uint32): uint32 {
    if (scalar < 0x80) return 1;
    if (scalar < 0x800) return 2;
    if (scalar < 0x10000) return 3;
    return 4;
}

export class SourceCursor {
    private offset: uint32;
    private bytes: uint32;
    private starts: Uint32Vector;
    private readonly source: SourceText;
    private saved: uint32 | null;
    private savedBytes: uint32;

    constructor(source: SourceText) {
        this.source = source;
        this.offset = 0;
        this.saved = null;
        this.savedBytes = 0;
        this.bytes = 0;
        this.starts = new Uint32Vector(source.length + 1);
        this.starts.append(0);
    }

    position(): uint32 {
        return this.offset;
    }

    bytePosition(): uint32 {
        return this.bytes;
    }

    mark(this: mut<SourceCursor>): void {
        if (this.saved !== null) throw new Error("Nested cursor mark");
        this.saved = this.offset;
        this.savedBytes = this.bytes;
    }

    settle(this: mut<SourceCursor>, commit: boolean): void {
        if (this.saved === null) throw new Error("Unmarked cursor");
        if (!commit) {
            this.offset = this.saved;
            this.bytes = this.savedBytes;
            while (this.starts.at(this.starts.count() - 1) > this.offset) this.starts.pop();
        }
        this.saved = null;
    }

    read(this: mut<SourceCursor>): uint32 | null {
        const scalar = this.source.scalarAt(this.offset);
        if (scalar === null) return null;
        const units: uint32 = scalar < 0x10000 ? 1 : 2;
        this.offset += units;
        this.bytes += byteWidth(scalar);
        if (scalar === 10 || scalar === 0x2028 || scalar === 0x2029
            || (scalar === 13 && this.source.scalarAt(this.offset) !== 10)) {
            this.starts.append(this.offset);
        }
        return scalar;
    }

    lineAt(offset: uint32): LineLookup {
        if (!isUint32(offset) || !fits(offset, 0, this.offset)) return LineLookup.beyond(this.offset);
        let first: uint32 = 0;
        let end = this.starts.count();
        while (end - first > 1) {
            const width = end - first;
            const middle = first + (width - width % 2) / 2;
            if (this.starts.at(middle) <= offset) first = middle;
            else end = middle;
        }
        return LineLookup.found(first);
    }

    columnAt(offset: uint32): uint32 | null {
        const line = this.lineAt(offset).ordinal();
        if (line === null) return null;
        return offset - this.starts.at(line);
    }
}
