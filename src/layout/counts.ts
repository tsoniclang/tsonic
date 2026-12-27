import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { libraryAtomic, libraryGuard, libraryMutex, libraryShared, libraryWeak } from "@names/declarations/standard";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import { SharedOwners } from "@program/targets/shared-owners";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { SharedMemory } from "./model/memory.js";
import { ArrayShape, ObjectShape, FunctionShape, HandleShape, ListShape, MapShape, ResourceShape, type Shapes, UnionShape, ViewShape } from "./model/shape.js";

class Way implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Way): boolean { return this.label === other.label; }
}

export type { Way };

// No other thread can have the value.
export const waySimple = new Way("simple");
// Code outside of the program can have it, but it must stay in its thread.
export const wayLocal = new Way("local");
// It can be in several threads, so what changes is in shared memory.
export const wayAcross = new Way("across");

// Where the owners of a `Shared`, an `Atomic` and a `Mutex` can be.
export class Threads {
    // By type. Empty without a worker.
    private ways: List<Way>;
    // Types whose values cannot be copied to another thread without a difference that a program can see.
    private bound: Uint32Vector;
    // By the type inside: one for a `Mutex` that code outside can have.
    private locked: Uint32Vector;

    constructor(program: Program, shapes: Shapes, memory: SharedMemory, selected: Selection, worker: boolean) {
        const count = program.types.count();
        this.ways = createList<Way>();
        this.bound = zeros(count);
        this.locked = zeros(count);
        if (!worker) return;
        const owners = new SharedOwners(program, selected);
        // From a type to those that contain it.
        let around = new Graph(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            if (!shapes.closed(type)) continue;
            this.type(program, shapes, memory, around, type);
            const shape = shapes.at(type);
            const payload = is<ResourceShape>(shape) && shape.library.same(libraryMutex) ? shape.payload : null;
            if (payload !== null && owners.reached(type)) this.locked.replace(payload.position, 1);
        }
        around.spread(this.bound);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            const shape = shapes.closed(type) ? shapes.at(type) : null;
            const way = is<ResourceShape>(shape) ? this.way(memory, owners, shape, type) : waySimple;
            appendRow(this.ways, way);
        }
    }

    // `handle` is a `Shared`, a `Weak`, an `Atomic`, a `Mutex` or a `Guard`.
    at(handle: TypeId): Way { return rowCount(this.ways) === 0 ? waySimple : rowAt(this.ways, handle.position); }

    private way(memory: SharedMemory, owners: SharedOwners, shape: ResourceShape, type: TypeId): Way {
        const library = shape.library;
        const payload = shape.payload;
        if (payload === null) return waySimple;
        if (library.same(libraryAtomic)) return owners.reached(type) ? wayAcross : waySimple;
        if (library.same(libraryShared) || library.same(libraryWeak)) {
            if (!owners.cross(payload)) return waySimple;
            return this.bound.at(payload.position) === 0 ? wayAcross : wayLocal;
        }
        if (!library.same(libraryMutex) && !library.same(libraryGuard)) return waySimple;
        if (this.locked.at(payload.position) === 0) return waySimple;
        return memory.fits(payload) ? wayAcross : wayLocal;
    }

    private type(this: mut<Threads>, program: Program, shapes: Shapes, memory: SharedMemory, around: mut<Graph>, type: TypeId): void {
        const shape = shapes.at(type);
        if (is<ArrayShape>(shape)) around.connect(shape.element.position, type.position);
        else if (is<ListShape>(shape)) around.connect(shape.element.position, type.position);
        else if (is<MapShape>(shape)) {
            const value = shape.value;
            if (value !== null) around.connect(value.position, type.position);
        }
        else if (is<ObjectShape>(shape)) this.fields(program, around, shape, type);
        else if (is<UnionShape>(shape)) {
            for (let position: uint32 = 0; position < shape.count; position += 1) {
                around.connect(program.types.alternative(type, position).position, type.position);
            }
        } else if (is<ResourceShape>(shape)) this.resource(memory, around, shape, type);
        else if (is<FunctionShape | ViewShape | HandleShape>(shape)) this.bound.replace(type.position, 1);
    }

    // What changes in an `Atomic` and in a `Mutex` that fits is in shared memory already.
    private resource(this: mut<Threads>, memory: SharedMemory, around: mut<Graph>, shape: ResourceShape, type: TypeId): void {
        const library = shape.library;
        const payload = shape.payload;
        if (library.same(libraryAtomic)) return;
        if (library.same(libraryMutex) && payload !== null && memory.fits(payload)) return;
        if (payload !== null && (library.same(libraryShared) || library.same(libraryWeak))) around.connect(payload.position, type.position);
        else this.bound.replace(type.position, 1);
    }

    // The identity of a `@reference` class would be lost, and so would a loan in a field.
    private fields(this: mut<Threads>, program: Program, around: mut<Graph>, shape: ObjectShape, type: TypeId): void {
        const form = shape.form;
        if (form !== null && form.reference) this.bound.replace(type.position, 1);
        const fields = shape.fields;
        for (let position: uint32 = 0; position < fields.count; position += 1) {
            const field = program.field(program.at(fields, position));
            if (field.content.owned()) around.connect(field.type.position, type.position);
            else this.bound.replace(type.position, 1);
        }
    }
}
