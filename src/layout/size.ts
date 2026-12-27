import type { Selection } from "@program/targets/selection/selection";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { TypeRow } from "@types/rows/type-rows";
import type { Type } from "../tree/type.js";
import type { Field, ClassLayout } from "@core/storage/layout";
import { attrAlign } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindUnion } from "@types/domains/domains";
import { identity, fieldAt, ownStruct } from "./class.js";

// Conservative placement budget. Count each occurrence, including both
// paths through a diamond. Stop before expanding an oversized product.
// Unions contribute their tag and arms. A borrowed field ends its path.
const inlinePlaces: uint32 = 256;

// A selection owns exactly one table for its checked program. The
// physical payload of an identity object can itself need backing even
// though an occurrence of the object is always a single pointer.
export class ShapeTable {
    readonly placement: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];

    constructor(program: Program) {
        let flags = zeros(program.types.count());
        let pending: TypeId[] = [];
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const large = ownStruct(program, type) && oversized(program, type, pending);
            const source: borrow<ClassLayout | null> = program.classLayout(type);
            const marker = source === null ? null : program.attributes.find(source.origin, attrAlign);
            const aligned = marker !== null && program.attributes.alignment(marker) > 8;
            if (large || aligned) flags.replace(i, large ? 2 : 1);
        }
        this.placement = move(flags);
        this.indices = zeros(0);
        this.aggregates = [];
    }
}

export class Shapes {
    readonly program: borrow<Program, program>;
    readonly table: borrow<ShapeTable, table>;
    readonly selected: borrow<Selection, selected>;
    readonly owners: borrow<Map<uint32, string>, owners>;
    constructor(program: Program, table: ShapeTable, selected: Selection, owners: Map<uint32, string>) {
        this.owners = owners;
        this.selected = selected;
        this.program = program;
        this.table = table;
    }
}

export function separate(shapes: Shapes, root: TypeId): boolean {
    return shapes.table.placement.at(root.position) !== 0 && !identity(shapes.program, root);
}

export function largePayload(shapes: Shapes, root: TypeId): boolean {
    return shapes.table.placement.at(root.position) === 2;
}

function oversized(program: Program, root: TypeId, pending: mut<TypeId[]>): boolean {
    pending.clear();
    pending.add(root);
    let left = inlinePlaces;
    for (let i: uint32 = 0; i < pending.count; i += 1) {
        const type = pending[i];
        if (i !== 0 && identity(program, type)) continue;
        if (program.types.kind(type).same(kindUnion)) {
            const count = program.types.memberCount(type);
            if (count > left) return true;
            left -= count;
            for (let n: uint32 = 0; n < count; n += 1) pending.add(program.types.member(type, n));
        } else {
            const fields = program.fieldsOf(type);
            if (fields === null) continue;
            if (fields.count > left) return true;
            left -= fields.count;
            for (let n: uint32 = 0; n < fields.count; n += 1) {
                const field: Field = fieldAt(program, type, n);
                if (field.content.owned()) pending.add(field.type);
            }
        }
    }
    return false;
}
