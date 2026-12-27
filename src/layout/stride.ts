import { Cleanup } from "@core/storage/layout";
import type { Field } from "@core/storage/layout";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindArray, kindBoolean, kindInt8, kindUInt8, kindInt16, kindUInt16, kindFloat16, kindBFloat16,
    kindInt32, kindUInt32, kindFloat32, kindInt64, kindUInt64, kindFloat64, kindString, kindError, kindList,
    kindSlice, kindCallable, kindInterface, kindMap, kindSet, kindUnion, kindAbsence, kindNever, kindUnknown } from "@types/domains/domains";
import { identity, clrHandle, opaqueValue, fieldAt, inlineCount, ownStruct } from "./class.js";
import { type Shapes, separate } from "./size.js";

class Stride implements ImplicitlyCopyable {
    bytes: uint32;
    align: uint32;
    release: boolean;
    constructor(bytes: uint32, align: uint32, release: boolean) {
        this.bytes = bytes;
        this.align = align;
        this.release = release;
    }
}

function rounded(n: uint32, align: uint32): uint32 {
    return n + (align - n % align) % align;
}

function scalar(program: Program, type: TypeId): uint32 {
    const k = program.types.kind(type);
    if (k.same(kindBoolean) || k.same(kindInt8) || k.same(kindUInt8) || k.same(kindNever) || k.same(kindAbsence)) return 1;
    if (k.same(kindInt16) || k.same(kindUInt16) || k.same(kindFloat16) || k.same(kindBFloat16)) return 2;
    if (k.same(kindInt32) || k.same(kindUInt32) || k.same(kindFloat32)) return 4;
    if (k.same(kindInt64) || k.same(kindUInt64) || k.same(kindFloat64)) return 8;
    return 0;
}

// Native descriptors terminate recursion. Each enclosing dimension pays
// for exactly one physical child per element, including its trailing pad.
function extent(item: Stride, count: uint32): Stride {
    if (count > 4096 / item.bytes) return new Stride(16, 8, true);
    const align: uint32 = count === 0 ? 1 : item.align;
    const size: uint32 = count === 0 ? 1 : item.bytes * count;
    if (!item.release) return new Stride(size, align, false);
    const outer: uint32 = align > 4 ? align : 4;
    return new Stride(rounded(rounded(size, 4) + 4, outer), outer, true);
}

function shape(shapes: Shapes, id: TypeId): Stride {
    const program: borrow<Program> = shapes.program;
    const width = scalar(program, id);
    if (width !== 0) return new Stride(width, width, false);
    const k = program.types.kind(id);
    if (k.same(kindUnknown) || clrHandle(program, id)) return new Stride(24, 8, true);
    if (k.same(kindError)) return new Stride(8, 8, true);
    if (k.same(kindList) || k.same(kindString)) return new Stride(16, 8, true);
    if (k.same(kindSlice)) return new Stride(16, 8, false);
    if (k.same(kindCallable) || k.same(kindInterface)) return new Stride(40, 8, true);
    if (k.same(kindMap) || k.same(kindSet)) return new Stride(32, 8, true);
    if (k.same(kindArray)) {
        const count = program.types.size(program.types.extent(id));
        if (count !== null && count === 0) return new Stride(1, 1, false);
        if (count !== null) return extent(shape(shapes, program.types.argument(id, 0)), count);
        return new Stride(16, 8, true);
    }
    // Without a published stride, positive arrays must use the native
    // block whose allocator measures sizeof(T) at the point of use.
    if (opaqueValue(program, id)) return new Stride(4097, 8, false);
    const count = inlineCount(program, id);
    if (count !== null) {
        const item = shape(shapes, program.types.argument(id, 0));
        if (count > 4096 / item.bytes) return new Stride(8, 8, true);
        return extent(item, count);
    }
    if (k.same(kindUnion)) return variant(shapes, id);
    if (!ownStruct(program, id) || identity(program, id) || separate(shapes, id)) return new Stride(8, 8, true);
    const fields = program.fieldsOf(id);
    let item = new Stride(0, 1, is<Cleanup>(program.cleanup(id)));
    if (fields !== null) for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field: Field = fieldAt(program, id, i);
        const part = field.content.owned() ? shape(shapes, field.type) : borrowed(program, field.type);
        item.bytes = rounded(item.bytes, part.align) + part.bytes;
        if (item.bytes > 4096) return new Stride(4097, 8, true);
        if (part.align > item.align) item.align = part.align;
        if (part.release) item.release = true;
    }
    item.bytes = item.bytes === 0 ? 1 : rounded(item.bytes, item.align);
    return item;
}

function borrowed(program: Program, type: TypeId): Stride {
    const kind = program.types.kind(type);
    if (kind.same(kindSlice)) return new Stride(16, 8, false);
    if (kind.same(kindCallable) || kind.same(kindInterface)) return new Stride(40, 8, false);
    if (kind.same(kindUnion)) return new Stride(24, 8, false);
    return new Stride(8, 8, false);
}

function variant(shapes: Shapes, id: TypeId): Stride {
    const program: borrow<Program> = shapes.program;
    let payload = new Stride(1, 1, is<Cleanup>(program.cleanup(id)));
    for (let i: uint32 = 0; i < program.types.memberCount(id); i += 1) {
        const part = shape(shapes, program.types.member(id, i));
        if (part.bytes > payload.bytes) payload.bytes = part.bytes;
        if (part.align > payload.align) payload.align = part.align;
        if (part.release) payload.release = true;
    }
    const align: uint32 = payload.align > 4 ? payload.align : 4;
    return new Stride(rounded(align + payload.bytes, align), align, payload.release);
}

export function fits(shapes: Shapes, element: TypeId, count: uint32): boolean {
    return count === 0 || count <= 4096 / shape(shapes, element).bytes;
}

export function tracked(shapes: Shapes, element: TypeId): boolean {
    return shape(shapes, element).release;
}
