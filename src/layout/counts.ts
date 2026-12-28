import type { TypeContents } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { libraryAtomic, libraryWord, libraryGuard, libraryMutex, libraryShared, libraryWeak } from "@names/declarations/standard";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { SharedOwners } from "@program/targets/shared-owners";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import type { SharedMemory } from "./model/memory.js";
import { ObjectShape, FunctionShape, HandleShape, ResourceShape, type Shape, type Shapes, ViewShape } from "./model/shape.js";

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
    // JS storage exclusions, propagated to containing values by TypeContents.
    private bound: Uint32Vector;
    // By the type inside: one for a `Mutex` that code outside can have.
    private locked: Uint32Vector;

    constructor(contents: TypeContents, shapes: Shapes, memory: SharedMemory, owners: SharedOwners, worker: boolean) {
        const count = contents.named().count();
        this.ways = createList<Way>();
        this.bound = zeros(count);
        this.locked = zeros(count);
        if (!worker) return;
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            if (!shapes.closed(type)) continue;
            const shape = shapes.at(type);
            if (contents.containsLoan(type) || confined(shape, memory)) this.bound.replace(position, 1);
            const payload = is<ResourceShape>(shape) && shape.library.same(libraryMutex) ? shape.payload : null;
            if (payload !== null && owners.reached(type)) this.locked.replace(payload.position, 1);
        }
        contents.named().spread(this.bound);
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
        if (library.same(libraryWord)) return wayAcross;
        if (library.same(libraryAtomic)) return owners.reached(type) ? wayAcross : waySimple;
        if (library.same(libraryShared) || library.same(libraryWeak)) {
            if (!owners.cross(payload)) return waySimple;
            return this.bound.at(payload.position) === 0 ? wayAcross : wayLocal;
        }
        if (!library.same(libraryMutex) && !library.same(libraryGuard)) return waySimple;
        if (this.locked.at(payload.position) === 0) return waySimple;
        return memory.fits(payload) ? wayAcross : wayLocal;
    }
}

// Identity, callbacks and live resources have no transferable JS layout.
function confined(shape: Shape, memory: SharedMemory): boolean {
    if (is<FunctionShape | ViewShape | HandleShape>(shape)) return true;
    if (is<ObjectShape>(shape)) {
        const form = shape.form;
        return form !== null && form.reference;
    }
    if (!is<ResourceShape>(shape)) return false;
    const library = shape.library;
    if (library.same(libraryWord) || library.same(libraryAtomic) || library.same(libraryShared) || library.same(libraryWeak)) return false;
    const payload = shape.payload;
    return !library.same(libraryMutex) || payload === null || !memory.fits(payload);
}
