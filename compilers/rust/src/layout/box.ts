import { roleSimdPacked } from "@source/facts";
import type { Selection } from "@program/targets/publication/select";
import { rowAt, rowCount } from "@platform/list";
import type { TypeContents } from "@program/types/type-contents";
import { Circles } from "@base/order/circles";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import {
    kindNominal,
    kindChar,
    kindBoolean,
    kindAbsence,
    kindArray,
    kindRecord,
    kindUnion,
} from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// An inline payload needs a box exactly when it closes a Rust layout cycle.
// A zero-length array is represented by PhantomData and adds no inline edge.
export function placesOf(program: Program, contents: TypeContents): Graph {
    let graph = new Graph(program.types.count());
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        for (let i = contents.first(type); i !== 0; i = contents.next(i)) {
            const edge = contents.edge(i);
            if (!edge.inline) {
                continue;
            }
            if (program.types.kind(type).same(kindArray)) {
                const extent = program.types.size(program.types.extent(type));
                if (extent !== null && extent === 0) {
                    continue;
                }
            }
            graph.connect(edge.type.position, position);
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

// The verified Copy operation grants permission. This walk only decides
// whether Rust can duplicate the representation without calling Clone.
// Use the same in-place edges as boxing. A loan field is already a pointer.
export function needsClone(program: Program, selection: Selection, places: Graph, boxes: Boxes): Uint32Vector {
    let marks = zeros(program.types.count());
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        const type = row.subject;
        if (!is<Id<TypeRow>>(type) || row.reason !== "Type") {
            continue;
        }
        const kind = program.types.storageKind(type);
        if (kind.numeric() || kind.same(kindChar) || kind.same(kindBoolean) || kind.same(kindAbsence)) {
            continue;
        }
        if (kind.same(kindNominal) || kind.same(kindArray) || kind.same(kindUnion) || kind.same(kindRecord)) {
            const row: borrow<ClassLayout | null> = program.classLayout(type);
            const external = row !== null && row.form.external !== null;
            const lanes =
                row !== null &&
                roleSimdPacked.same(row.form.runtime) &&
                program.types.argumentCount(type) !== 0 &&
                program.types.kind(program.types.argument(type, 0)).numeric();
            if ((!external || lanes) && !boxes.has(type) && program.implicit(type)) {
                continue;
            }
        }
        marks.replace(type.position, 1);
    }
    places.spread(marks);
    return move(marks);
}
