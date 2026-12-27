import { Circles } from "@base/order/circles";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray, kindAtomic, kindMutex, kindRecord, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// From each type to the types whose values have a value of it in place, and not in a block.
export function placesOf(program: Program): Graph {
    let graph = new Graph(program.types.count());
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.open(type)) continue;
        const kind = program.types.kind(type);
        if (kind.same(kindArray) || kind.same(kindAtomic) || kind.same(kindMutex)) graph.connect(program.types.argument(type, 0).position, position);
        if (!kind.same(kindUnion) && !kind.same(kindRecord)) continue;
        for (let part: uint32 = 0; part < program.types.partCount(type); part += 1) graph.connect(program.types.part(type, part).position, position);
    }
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const layout: borrow<ClassLayout | null> = program.classLayout(new Id<TypeRow>(position));
        if (layout === null) continue;
        for (let at: uint32 = 0; at < layout.fields.count; at += 1) {
            const field = program.field(program.at(layout.fields, at));
            if (field.content.owned()) graph.connect(field.type.position, layout.type.position);
        }
    }
    return move(graph);
}

// The types that would contain themselves in place. As an arm of a union such a value is in a block, in every union.
export class Boxes {
    private readonly circles: Circles;

    constructor(places: Graph) { this.circles = new Circles(places); }

    // Whether an arm of this type is in a block of its own.
    has(arm: TypeId): boolean { return this.circles.of(arm.position) !== null; }
}
