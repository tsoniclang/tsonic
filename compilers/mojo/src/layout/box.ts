import { Circles } from "@base/order/circles";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeContents } from "@program/types/type-contents";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { genericClass } from "./class.js";

// Mojo must break physical cycles only along parts that shared places inline.
export function placesOf(count: uint32, contents: TypeContents): Graph {
    let graph = new Graph(count);
    for (let position: uint32 = 0; position < count; position += 1) {
        const type = new Id<TypeRow>(position);
        for (let cursor = contents.first(type); cursor !== 0; cursor = contents.next(cursor)) {
            const edge = contents.edge(cursor);
            if (edge.inline) {
                graph.connect(edge.type.position, position);
            }
        }
    }
    return move(graph);
}

// The types that would contain themselves in place. As an arm of a union such a value is in a block, in every union. One
// application decides for its declaration, because a struct says it once for all arguments.
export class Boxes {
    // By type: one if it is such a type.
    private marks: Uint32Vector;

    constructor(program: Program, places: Graph) {
        const circles = new Circles(places);
        const count = program.types.count();
        this.marks = zeros(count);
        let declarations = new PairIndex();
        for (let i: uint32 = 0; i < count; i += 1) {
            if (circles.of(i) !== null) {
                this.marks.replace(i, 1);
                const type = new Id<TypeRow>(i);
                if (genericClass(program, type)) {
                    declarations.insert(program.types.nominalOwner(type).position, 0, 1);
                }
            }
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (genericClass(program, type)) {
                const known = declarations.lookup(program.types.nominalOwner(type).position, 0);
                this.marks.replace(i, known === null ? 0 : 1);
            }
        }
    }

    // Whether an arm of this type is in a block of its own.
    has(arm: TypeId): boolean {
        return this.marks.at(arm.position) !== 0;
    }
}
