import { Circles } from "@base/order/circles";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { move, type uint32 } from "@platform/core";
import type { TypeContents } from "@program/types/type-contents";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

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

// The types that would contain themselves in place. As an arm of a union such a value is in a block, in every union.
export class Boxes {
    private readonly circles: Circles;

    constructor(places: Graph) {
        this.circles = new Circles(places);
    }

    // Whether an arm of this type is in a block of its own.
    has(arm: TypeId): boolean {
        return this.circles.of(arm.position) !== null;
    }
}
