import { Id } from "@base/identity/id";
import { appendRow, createList, exchangeRow, type List, rowAt } from "@platform/list";
import { type Library, libraryMutex } from "@names/declarations/standard";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { ArrayShape, ObjectShape, formNull, formNumber, formObject, formString, NumberShape, PlainShape, ResourceShape, type Shape, type Shapes,
    UnionShape, width } from "./shape.js";

// The largest value beside the word of the lock.
const largest: uint32 = 0xffff_fff8;
const deepest: uint32 = 128;

// The bytes in front of the arm of a union, which hold the position of the arm.
export function armBytes(arms: uint32): uint32 {
    if (arms <= 256) return 1;
    return arms <= 65536 ? 2 : 4;
}

function joined(left: uint32, right: uint32): uint32 | null {
    return left > largest - right ? null : left + right;
}

class Extent implements ImplicitlyCopyable {
    readonly bytes: uint32;
    readonly height: uint32;
    constructor(bytes: uint32, height: uint32) {
        this.bytes = bytes;
        this.height = height;
    }
}

// A Mutex uses compact bytes except where a packed type fixes offsets and stride.
export class SharedMemory {
    private sizes: List<Extent | null>;

    constructor(program: Program, shapes: Shapes) {
        this.sizes = createList<Extent | null>();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) appendRow<Extent | null>(this.sizes, null);
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            const payload = shapes.closed(type) ? locked(shapes.at(type), libraryMutex) : null;
            if (payload !== null) this.measure(program, shapes, payload, 0);
        }
    }

    // Whether the value of a `Mutex` with this type inside can be in shared memory.
    fits(payload: TypeId): boolean { return rowAt(this.sizes, payload.position) !== null; }

    // The size of a type that fits.
    size(type: TypeId): uint32 {
        const known = rowAt(this.sizes, type.position);
        if (known === null) throw new Error("Expected a shared memory layout");
        return known.bytes;
    }

    // Null for a type without a fixed size, and for one that is too large.
    private measure(this: mut<SharedMemory>, program: Program, shapes: Shapes, type: TypeId, depth: uint32): Extent | null {
        if (depth === deepest) return null;
        const known = rowAt(this.sizes, type.position);
        if (known !== null) return known.height > deepest - depth ? null : known;
        // A class that no function of the program uses.
        if (!shapes.closed(type)) return null;
        const shape = shapes.at(type);
        let size: Extent | null = null;
        if (is<NumberShape>(shape)) size = new Extent(width(shape.domain) / 8, 1);
        else if (is<ObjectShape>(shape)) size = this.fields(program, shapes, type, depth);
        else if (is<ArrayShape>(shape)) size = this.elements(program, shapes, shape, depth);
        else if (is<UnionShape>(shape)) size = this.arms(program, shapes, type, depth);
        else {
            const bytes = plain(shape);
            if (bytes !== null) size = new Extent(bytes, 1);
        }
        if (size !== null) exchangeRow<Extent | null>(this.sizes, type.position, size);
        return size;
    }

    private fields(this: mut<SharedMemory>, program: Program, shapes: Shapes, type: TypeId, depth: uint32): Extent | null {
        const shape = shapes.at(type);
        if (!is<ObjectShape>(shape)) return null;
        const plan = program.packed(type);
        // The object that comes out again is another one.
        const form = shape.form;
        if (form !== null && form.reference) return null;
        let total: uint32 = 0;
        let height: uint32 = 1;
        for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
            const field = program.field(program.at(shape.fields, position));
            if (!field.content.owned()) return null;
            const size = this.measure(program, shapes, field.type, depth + 1);
            if (size === null) return null;
            if (size.height >= height) height = size.height + 1;
            if (plan !== null) {
                // The nested adapter must cover exactly the planned field.
                const bytes = plan.field(position).size;
                if (!bytes.fits(32) || bytes.word3 !== size.bytes) return null;
                continue;
            }
            const next = joined(total, size.bytes);
            if (next === null) return null;
            total = next;
        }
        if (plan === null) return new Extent(total, height);
        const stride = plan.stride();
        if (stride === null || !stride.fits(32) || stride.word3 > largest) return null;
        return new Extent(stride.word3, height);
    }

    private elements(this: mut<SharedMemory>, program: Program, shapes: Shapes, shape: ArrayShape, depth: uint32): Extent | null {
        const count = shape.length;
        if (count === 0) return new Extent(0, 1);
        const size = this.measure(program, shapes, shape.element, depth + 1);
        if (size === null) return null;
        return size.bytes > largest / count ? null : new Extent(size.bytes * count, size.height + 1);
    }

    private arms(this: mut<SharedMemory>, program: Program, shapes: Shapes, type: TypeId, depth: uint32): Extent | null {
        const count = program.types.alternativeCount(type);
        let widest: uint32 = 0;
        let height: uint32 = 1;
        for (let position: uint32 = 0; position < count; position += 1) {
            const size = this.measure(program, shapes, program.types.alternative(type, position), depth + 1);
            if (size === null) return null;
            if (size.bytes > widest) widest = size.bytes;
            if (size.height >= height) height = size.height + 1;
        }
        const bytes = joined(widest, armBytes(count));
        return bytes === null ? null : new Extent(bytes, height);
    }
}

function locked(shape: Shape, library: Library): TypeId | null {
    return is<ResourceShape>(shape) && shape.library.same(library) ? shape.payload : null;
}

function plain(shape: Shape): uint32 | null {
    if (!is<PlainShape>(shape) || shape.form.same(formString) || shape.form.same(formObject)) return null;
    if (shape.form.same(formNull)) return 0;
    return shape.form.same(formNumber) ? 4 : 1;
}
