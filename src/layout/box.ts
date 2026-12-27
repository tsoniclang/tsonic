import { Circles } from "@base/order/circles";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindNominal, kindBoolean, kindIndex, kindEntry, kindAbsence, kindArray, kindAtomic, kindMutex, kindRecord, kindUnion } from "@types/domains/domains";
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
    for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
        const layout = program.rows.classes.at(new Id<ClassLayout>(position));
        for (let at: uint32 = 0; at < layout.fields.count; at += 1) {
            const field = program.rows.fields.at(program.rows.pool.at(layout.fields, at));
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

// The verified Copy operation grants permission. This walk only decides
// whether Rust can duplicate the representation without calling Clone.
// Use the same in-place edges as boxing. A loan field is already a pointer.
export function needsClone(program: Program, places: Graph, boxes: Boxes): Uint32Vector {
    let marks = zeros(program.types.count());
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const kind = program.types.kind(type);
        if (kind.numeric() || kind.same(kindBoolean) || kind.same(kindIndex) || kind.same(kindEntry) || kind.same(kindAbsence)) continue;
        if (kind.same(kindNominal) || kind.same(kindArray) || kind.same(kindUnion) || kind.same(kindRecord)) {
            const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
            const external = row !== null && row.form.external !== null;
            const allowed = program.rows.layoutCopies(type);
            if (!external && !boxes.has(type) && allowed !== null && allowed) continue;
        }
        marks.replace(i, 1);
    }
    places.spread(marks);
    return move(marks);
}
