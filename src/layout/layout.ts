import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type Library, libraryAtomic, libraryError, libraryMutex, libraryShared, libraryWeak } from "@names/declarations/standard";
import { type borrow, is, move, type origins, type uint32 } from "@platform/core";
import { storage, type StorageUses } from "@program/targets/selection/storage";
import type { LoanNodes } from "@program/loans/nodes";
import { SharedOwners } from "@program/targets/shared-owners";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/selection/selection";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import type { TypeRow } from "@types/rows/type-rows";
import { ObjectInputs } from "./loans/forms.js";
import { Maps } from "./maps.js";
import { Classes } from "./classes.js";
import { FixedTypes } from "./fixed.js";
import { SharedMemory } from "./model/memory.js";
import { ResourceShape, Shapes } from "./model/shape.js";
import { Threads } from "./counts.js";
import { Tags } from "./model/union.js";

// Whether a release does something for a value of the library itself. The garbage collector does the rest for the others.
function counted(library: Library): boolean {
    return !library.same(libraryWeak) && !library.same(libraryAtomic) && !library.same(libraryError) && !library.same(libraryMutex);
}

// By type: one if it is a type of the library that has something to release.
function countedTypes(program: Program, shapes: Shapes, owners: SharedOwners, outside: Outside): Uint32Vector {
    let own = zeros(program.types.count());
    for (let position: uint32 = 0; position < own.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (!shapes.closed(type)) continue;
        const shape = shapes.at(type);
        if (!is<ResourceShape>(shape) || !counted(shape.library)) continue;
        const payload = shape.payload;
        if (shape.library.same(libraryShared) && payload !== null && !owners.cross(payload) && !outside.crosses(type)) continue;
        own.replace(position, 1);
    }
    return move(own);
}

// How a program is represented in JavaScript. It is computed once, before any body is emitted.
export class Layout {
    readonly test: boolean;
    readonly bodies: borrow<BodyList, selection>;
    readonly shapes: Shapes;
    readonly tags: Tags;
    readonly inputs: origins<ObjectInputs, selection>;
    readonly storage: StorageUses;
    readonly nodes: borrow<LoanNodes, selection>;
    readonly maps: Maps;
    readonly classes: Classes;
    readonly fixed: FixedTypes;
    readonly outside: borrow<Outside, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly memory: SharedMemory;
    readonly threads: Threads;

    // `worker`: the output runs in a worker, so other threads can exist.
    constructor(program: Program, selection: Selection, worker: boolean, test: boolean) {
        this.test = test;
        this.nodes = selection.loans.nodes;
        this.storage = storage(program, selection);
        const bodies: borrow<BodyList> = selection.bodies;
        const shapes = new Shapes(program);
        this.tags = new Tags(program, shapes);
        const owners = new SharedOwners(program, selection);
        const inputs = new ObjectInputs(program, selection);
        this.fixed = new FixedTypes(program, shapes, selection, owners);
        this.outside = selection.outside;
        const own = countedTypes(program, shapes, owners, selection.outside);
        const releasing = new Releasing(program, selection, own);
        this.maps = new Maps(program, selection, shapes, owners, releasing);
        this.classes = new Classes(program, selection, owners, inputs, releasing);
        this.releasing = move(releasing);
        this.inputs = move(inputs);
        this.memory = new SharedMemory(program, shapes);
        this.threads = new Threads(selection.contents, shapes, this.memory, owners, worker);
        this.bodies = bodies;
        this.shapes = move(shapes);
    }
}
