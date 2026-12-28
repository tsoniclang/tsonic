import type { Selection } from "@program/targets/selection/selection";
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { TypeRow } from "@types/rows/type-rows";
import type { Type } from "../tree/type.js";
import type { Field, ClassLayout } from "@core/storage/layout";
import { attrAlign } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindGuard, kindUnion } from "@types/domains/domains";
import { identity, fieldAt, ownStruct, platformOwner } from "./class.js";

// Coexisting fields add. All payloads of a tagged union start at offset
// zero, so only the largest arm and the tag occupy distinct places.
const inlinePlaces: uint32 = 256;

class Measure implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly union: boolean;
    readonly count: uint32;
    next: uint32;
    places: uint32;

    constructor(program: Program, type: TypeId) {
        this.type = type;
        this.union = program.types.kind(type).same(kindUnion);
        const fields = program.fieldsOf(type);
        this.count = this.union ? program.types.memberCount(type) : fields === null ? 0 : fields.count;
        this.next = 0;
        this.places = this.union ? 1 : this.count;
    }

    child(program: Program): TypeId | null {
        if (this.union) return program.types.member(this.type, this.next);
        const field: Field = fieldAt(program, this.type, this.next);
        return field.content.owned() ? field.type : null;
    }
}

// A missing count has not been visited. One marks an unfinished shape.
// Completed counts start at two to distinguish an empty product.
function measure(program: Program, root: TypeId, flags: mut<Uint32Vector>, sizes: mut<Uint32Vector>, stack: mut<Measure[]>): void {
    if (sizes.at(root.position) !== 0) return;
    sizes.replace(root.position, 1);
    stack.add(new Measure(program, root));
    while (stack.count !== 0) {
        const top = stack.count - 1;
        const current = stack[top];
        const index = current.type.position;
        if (current.next === current.count || current.places > inlinePlaces) {
            if (current.places > inlinePlaces && !current.union) flags.replace(index, 2);
            const size: uint32 = flags.at(index) !== 0 ? 0 : current.places;
            sizes.replace(index, size + 2);
            stack.pop();
            continue;
        }
        const child = current.child(program);
        if (child !== null && !identity(program, child)) {
            const saved = sizes.at(child.position);
            if (saved === 0) {
                sizes.replace(child.position, 1);
                stack.add(new Measure(program, child));
                continue;
            }
            if (saved === 1) throw new Error("Recursive inline C# layout");
            const contents = saved - 2;
            if (!current.union) stack[top].places += contents;
            else if (contents + 1 > current.places) stack[top].places = contents + 1;
        }
        stack[top].next += 1;
    }
}

// A selection owns exactly one table for its checked program. The
// physical payload of an identity object can itself need backing even
// though an occurrence of the object is always a single pointer.
export class ShapeTable {
    readonly placement: Uint32Vector;
    readonly platformEnd: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];

    constructor(program: Program, selected: Selection) {
        let platform = zeros(program.types.count());
        let flags = zeros(program.types.count());
        let pending: Measure[] = [];
        let sizes = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type) && (program.types.kind(type).same(kindGuard) || platformOwner(program, type))) platform.replace(i, 1);
            const source: borrow<ClassLayout | null> = program.classLayout(type);
            const marker = source === null ? null : program.attributes.find(source.origin, attrAlign);
            if (marker !== null && program.attributes.alignment(marker) > 8) flags.replace(i, 1);
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (ownStruct(program, type)) measure(program, type, flags, sizes, pending);
        }
        selected.contents.owned().spread(platform);
        this.platformEnd = move(platform);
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
