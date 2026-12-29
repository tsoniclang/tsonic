import { carrierWord } from "@types/rows/carrier";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { libraryError } from "@names/declarations/standard";
import { type borrow, is, move, type origins, type uint32 } from "@platform/core";
import { storage, type StorageUses } from "@program/targets/selection/storage";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/selection/selection";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import type { TypeRow } from "@types/rows/type-rows";
import { ObjectInputs } from "./loans/forms.js";
import { Classes } from "./classes.js";
import { FixedTypes } from "./fixed.js";
import { ResourceShape, Shapes } from "./model/shape.js";
import { Tags } from "./model/union.js";

// By type: one if it is a type of the library that has something to release.
function countedTypes(program: Program, shapes: Shapes): Uint32Vector {
    let own = zeros(program.types.count());
    for (let position: uint32 = 0; position < own.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (!shapes.closed(type)) {
            continue;
        }
        const shape = shapes.at(type);
        const carrier = program.types.carrier(type);
        if (
            !is<ResourceShape>(shape) ||
            (carrier !== null && carrierWord.same(carrier.kind)) ||
            shape.library.same(libraryError)
        ) {
            continue;
        }
        own.replace(position, 1);
    }
    return move(own);
}

// How a program is represented in JavaScript. It is computed once, before any body is emitted.
export class Layout {
    readonly test: boolean;
    readonly selection: borrow<Selection, selection>;
    readonly bodies: borrow<BodyList, selection>;
    readonly shapes: Shapes;
    readonly tags: Tags;
    readonly inputs: origins<ObjectInputs, selection>;
    readonly storage: StorageUses;
    readonly classes: Classes;
    readonly fixed: FixedTypes;
    readonly outside: borrow<Outside, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly worker: boolean;

    // `worker`: the output runs in a worker, so other threads can exist.
    constructor(program: Program, selection: Selection, worker: boolean, test: boolean) {
        this.selection = selection;
        this.test = test;
        this.storage = storage(program, selection);
        const bodies: borrow<BodyList> = selection.bodies;
        const shapes = new Shapes(program);
        this.tags = new Tags(program, shapes);
        const inputs = new ObjectInputs(program, selection);
        this.fixed = new FixedTypes(program, shapes, selection);
        this.outside = selection.outside;
        const own = countedTypes(program, shapes);
        const releasing = new Releasing(program, selection, own);
        this.classes = new Classes(program, selection, inputs, releasing);
        this.releasing = move(releasing);
        this.inputs = move(inputs);
        this.worker = worker;
        this.bodies = bodies;
        this.shapes = move(shapes);
    }
}
