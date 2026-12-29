// LLD 01-wide-and-packed section 3. All sizes and offsets are unsigned byte counts.
import { PairIndex } from "../../base/identity/pair-index.js";
import { NumericBits } from "../../platform/bits.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { addWide, compareWide, multiplyWide, wideBits, wideInteger, wideWord } from "../../platform/wide.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export function validAlignment(bytes: uint32): boolean {
    return bytes !== 0 && (bytes & (bytes - 1)) === 0;
}

function advance(at: NumericBits, bytes: NumericBits, limit: NumericBits): NumericBits | null {
    const end = addWide(wideInteger(at), wideInteger(bytes));
    return compareWide(end, wideInteger(limit)) > 0 ? null : wideBits(end);
}

function rounded(at: NumericBits, alignment: uint32, limit: NumericBits): NumericBits | null {
    const remainder = at.word3 & (alignment - 1);
    return remainder === 0 ? at : advance(at, wideBits(wideWord(alignment - remainder)), limit);
}

export function arrayBytes(stride: NumericBits, count: NumericBits, limit: NumericBits): NumericBits | null {
    const bytes = multiplyWide(wideInteger(stride), wideInteger(count));
    return compareWide(bytes, wideInteger(limit)) > 0 ? null : wideBits(bytes);
}

export class PackedField implements ImplicitlyCopyable {
    readonly logical: uint32;
    readonly offset: NumericBits;
    readonly size: NumericBits;
    readonly natural: uint32;
    readonly alignment: uint32;

    constructor(logical: uint32, offset: NumericBits, size: NumericBits, natural: uint32, alignment: uint32) {
        this.logical = logical;
        this.offset = offset;
        this.size = size;
        this.natural = natural;
        this.alignment = alignment;
    }
}

// One layout per closed value class.
export class PackedPlacement {
    readonly type: TypeId;
    readonly cap: uint32;
    private readonly limit: NumericBits;
    private fields: List<PackedField>;
    private positions: PairIndex;
    private end: NumericBits;
    private required: uint32;

    constructor(type: TypeId, cap: uint32, outer: uint32, limit: NumericBits) {
        if (!validAlignment(cap) || !validAlignment(outer)) {
            throw new Error("Invalid packed alignment");
        }
        this.type = type;
        this.cap = cap;
        this.limit = limit;
        this.fields = createList<PackedField>();
        this.positions = new PairIndex();
        this.end = new NumericBits(0, 0, 0, 0);
        this.required = outer;
    }

    // In written order. A failed placement leaves the prefix unchanged.
    place(this: mut<PackedPlacement>, logical: uint32, size: NumericBits, natural: uint32): boolean {
        if (!validAlignment(natural)) {
            return false;
        }
        const alignment = natural < this.cap ? natural : this.cap;
        const offset = rounded(this.end, alignment, this.limit);
        if (offset === null) {
            return false;
        }
        const end = advance(offset, size, this.limit);
        if (end === null) {
            return false;
        }
        if (this.positions.insert(logical, 0, rowCount(this.fields)) !== null) {
            return false;
        }
        appendRow(this.fields, new PackedField(logical, offset, size, natural, alignment));
        this.end = end;
        if (this.required < alignment) {
            this.required = alignment;
        }
        return true;
    }

    count(): uint32 {
        return rowCount(this.fields);
    }
    at(written: uint32): PackedField {
        return rowAt(this.fields, written);
    }
    field(logical: uint32): PackedField {
        const written = this.positions.lookup(logical, 0);
        if (written === null) {
            throw new Error("No such packed field");
        }
        return this.at(written);
    }

    alignment(): uint32 {
        return this.required;
    }
    size(): NumericBits | null {
        return rounded(this.end, this.required, this.limit);
    }
    stride(): NumericBits | null {
        return this.size();
    }
}

// Exact indices and nested fields add to the displacement. Only a varying
// index reduces the base guarantee. Do not test alignment before the leaf.
export class PackedProjection implements ImplicitlyCopyable {
    readonly base: uint32;
    readonly offset: NumericBits;

    constructor(base: uint32, offset: NumericBits) {
        if (!validAlignment(base)) {
            throw new Error("Invalid base alignment");
        }
        this.base = base;
        this.offset = offset;
    }

    project(bytes: NumericBits, limit: NumericBits): PackedProjection | null {
        const next = advance(this.offset, bytes, limit);
        return next === null ? null : new PackedProjection(this.base, next);
    }

    index(stride: NumericBits, exact: NumericBits | null, limit: NumericBits): PackedProjection | null {
        if (exact !== null) {
            const bytes = arrayBytes(stride, exact, limit);
            return bytes === null ? null : this.project(bytes, limit);
        }
        let base = this.base;
        while ((stride.word3 & (base - 1)) !== 0) {
            base = base >> 1;
        }
        return new PackedProjection(base, this.offset);
    }

    aligned(required: uint32): boolean {
        return validAlignment(required) && this.base >= required && (this.offset.word3 & (required - 1)) === 0;
    }
}
