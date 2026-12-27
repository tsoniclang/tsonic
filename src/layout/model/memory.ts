import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type Library, libraryMutex } from "@names/declarations/standard";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { is, type mut, type uint32 } from "@platform/core";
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

// The types that a `Mutex` contains, as bytes without gaps.
export class SharedMemory {
    // One more than the size, or zero.
    private sizes: Uint32Vector;

    constructor(program: Program, shapes: Shapes) {
        this.sizes = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            const payload = shapes.closed(type) ? locked(shapes.at(type), libraryMutex) : null;
            if (payload !== null) this.measure(program, shapes, payload, 0);
        }
    }

    // Whether the value of a `Mutex` with this type inside can be in shared memory.
    fits(payload: TypeId): boolean { return this.sizes.at(payload.position) !== 0; }

    // The size of a type that fits.
    size(type: TypeId): uint32 { return this.sizes.at(type.position) - 1; }

    // Null for a type without a fixed size, and for one that is too large.
    private measure(this: mut<SharedMemory>, program: Program, shapes: Shapes, type: TypeId, depth: uint32): uint32 | null {
        const known = this.sizes.at(type.position);
        if (known !== 0) return known - 1;
        if (depth === deepest) return null;
        // A class that no function of the program uses.
        if (!shapes.closed(type)) return null;
        const shape = shapes.at(type);
        let size: uint32 | null = 0;
        if (is<NumberShape>(shape)) size = width(shape.domain) / 8;
        else if (is<ObjectShape>(shape)) size = this.fields(program, shapes, shape, depth);
        else if (is<ArrayShape>(shape)) size = this.elements(program, shapes, shape, depth);
        else if (is<UnionShape>(shape)) size = this.arms(program, shapes, type, depth);
        else size = plain(shape);
        if (size !== null) this.sizes.replace(type.position, size + 1);
        return size;
    }

    private fields(this: mut<SharedMemory>, program: Program, shapes: Shapes, shape: ObjectShape, depth: uint32): uint32 | null {
        // The object that comes out again is another one.
        const form = shape.form;
        if (form !== null && form.reference) return null;
        let total: uint32 = 0;
        for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
            const field = program.field(program.at(shape.fields, position));
            if (!field.content.owned()) return null;
            const size = this.measure(program, shapes, field.type, depth + 1);
            if (size === null) return null;
            const next = joined(total, size);
            if (next === null) return null;
            total = next;
        }
        return total;
    }

    private elements(this: mut<SharedMemory>, program: Program, shapes: Shapes, shape: ArrayShape, depth: uint32): uint32 | null {
        const count = shape.length;
        if (count === 0) return 0;
        const size = this.measure(program, shapes, shape.element, depth + 1);
        if (size === null) return null;
        return size > largest / count ? null : size * count;
    }

    private arms(this: mut<SharedMemory>, program: Program, shapes: Shapes, type: TypeId, depth: uint32): uint32 | null {
        const count = program.types.alternativeCount(type);
        let widest: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const size = this.measure(program, shapes, program.types.alternative(type, position), depth + 1);
            if (size === null) return null;
            if (size > widest) widest = size;
        }
        return joined(widest, armBytes(count));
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
