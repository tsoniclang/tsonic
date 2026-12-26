import type { Field } from "../core/storage/layout.js";
import { type ImplicitlyCopyable, type mut, move, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Program } from "../program/rows/program.js";
import { type Kind, kindArray, kindBoolean, kindAbsence, kindUnion, kindIndex, kindInt8, kindUInt8, kindInt16,
    kindUInt16, kindInt64, kindUInt64, kindFloat16, kindBFloat16, kindFloat64 } from "../types/domains/domains.js";
import type { TypeId } from "../types/rows/type-rows.js";

// Indices refer to earlier layouts. Arrays use a single child even at large extents.
export class Member implements ImplicitlyCopyable {
    readonly layout: uint32;
    readonly offset: uint32;
    constructor(layout: uint32, offset: uint32) { this.layout = layout; this.offset = offset; }
}

export class Layout {
    readonly type: TypeId;
    readonly encoding: string;
    size: uint32;
    alignment: uint32;
    stride: uint32;
    count: uint32;
    members: List<Member>;

    constructor(type: TypeId, encoding: string, size: uint32, alignment: uint32) {
        this.type = type;
        this.encoding = encoding;
        this.size = size;
        this.alignment = alignment;
        this.stride = size;
        this.count = 1;
        this.members = createList<Member>();
    }
}

// A view must be addressable by the shader's u32 byte index.
export function aligned(size: uint32, alignment: uint32): uint32 | null {
    if (alignment === 0) return null;
    const tail = size % alignment;
    if (tail === 0) return size;
    const padding = alignment - tail;
    if (padding > 0xffff_ffff - size) return null;
    return size + padding;
}

export function bytes(stride: uint32, count: uint32): uint32 | null {
    if (count !== 0 && stride > (0xffff_ffff - 0xffff_ffff % count) / count) return null;
    return stride * count;
}

function width(kind: Kind): uint32 {
    if (kind.same(kindInt8) || kind.same(kindUInt8)) return 1;
    if (kind.same(kindInt16) || kind.same(kindUInt16) || kind.same(kindFloat16) || kind.same(kindBFloat16)) return 2;
    if (kind.same(kindInt64) || kind.same(kindUInt64) || kind.same(kindFloat64)) return 8;
    return 4;
}

export class Layouts {
    rows: List<Layout>;
    constructor() { this.rows = createList<Layout>(); }

    find(type: TypeId): uint32 | null {
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            if (rowAt(this.rows, i).type.same(type)) return i;
        }
        return null;
    }

    // Native descriptors come from resolved links, never from the host class fields.
    native(this: mut<Layouts>, type: TypeId, size: uint32, alignment: uint32): boolean {
        if (alignment === 0 || alignment > 8 || (alignment & (alignment - 1)) !== 0) return false;
        if (size % alignment !== 0 || this.find(type) !== null) return false;
        appendRow(this.rows, new Layout(type, "native", size, alignment));
        return true;
    }

    layout(this: mut<Layouts>, program: Program, type: TypeId): uint32 | null {
        const known = this.find(type);
        if (known !== null) return known;
        const kind = program.types.kind(type);
        const size = width(kind);
        if (kind.numeric() || kind.same(kindIndex)) appendRow(this.rows, new Layout(type, "bits", size, size));
        else if (kind.same(kindBoolean)) appendRow(this.rows, new Layout(type, "boolean", 4, 4));
        else if (kind.same(kindAbsence)) appendRow(this.rows, new Layout(type, "absent", 0, 1));
        else if (kind.same(kindArray)) {
            const count = program.types.size(program.types.extent(type));
            const element = this.layout(program, program.types.argument(type, 0));
            if (element === null || count === null) return null;
            const stride = rowAt(this.rows, element).size;
            const total = bytes(stride, count);
            if (total === null) return null;
            let array = new Layout(type, "array", total, rowAt(this.rows, element).alignment);
            array.stride = stride;
            array.count = count;
            appendRow(array.members, new Member(element, 0));
            appendRow(this.rows, move(array));
        } else if (!this.aggregate(program, type, kind.same(kindUnion))) return null;
        return rowCount(this.rows) - 1;
    }

    private aggregate(this: mut<Layouts>, program: Program, type: TypeId, union: boolean): boolean {
        const declared = program.rows.classLayout(type);
        if (declared !== null && (declared.form.reference || declared.form.category !== null)) return false;
        const fields = program.rows.fieldsOf(type);
        if (!union && fields === null) return false;
        const count = fields === null ? program.types.alternativeCount(type) : fields.count;
        let result = new Layout(type, union ? "union" : "record", 0, union ? 4 : 1);
        for (let i: uint32 = 0; i < count; i += 1) {
            const part = fields === null ? program.types.alternative(type, i) : program.rows.fields.at(program.rows.pool.at<Field>(fields, i)).type;
            const index = this.layout(program, part);
            if (index === null) return false;
            const child = rowAt(this.rows, index);
            if (child.alignment > result.alignment) result.alignment = child.alignment;
            if (union) {
                if (child.size > result.size) result.size = child.size;
            } else {
                const offset = aligned(result.size, child.alignment);
                if (offset === null || child.size > 0xffff_ffff - offset) return false;
                appendRow(result.members, new Member(index, offset));
                result.size = offset + child.size;
            }
        }
        if (union) {
            const start = aligned(4, result.alignment);
            if (start === null || result.size > 0xffff_ffff - start) return false;
            result.size += start;
            for (let i: uint32 = 0; i < count; i += 1) {
                const index = this.find(program.types.alternative(type, i));
                if (index === null) return false;
                appendRow(result.members, new Member(index, start));
            }
        }
        const size = aligned(result.size, result.alignment);
        if (size === null) return false;
        result.size = size;
        result.stride = size;
        appendRow(this.rows, move(result));
        return true;
    }
}
