import { Addressed } from "./address.js";
import { storage, type StorageUses } from "@program/targets/selection/storage";
import { CaptureSlot, isResult, type Slot } from "@core/storage/slot";
import type { Selection } from "@program/targets/selection/selection";
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { TypeRow } from "@types/rows/type-rows";
import type { Type } from "../tree/type.js";
import type { Field } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindUnion, kindArray, kindSlice } from "@types/domains/domains";
import { identity, fieldAt, ownStruct, platformOwner } from "./class.js";

// All product fields and union data arms coexist. A managed link cuts
// the inline size walk, including the edge back into a recursive type.
const inlinePlaces: uint32 = 256;

class Measure implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly union: boolean;
    readonly extent: uint32 | null;
    readonly count: uint32;
    next: uint32;
    places: uint32;

    constructor(program: Program, type: TypeId) {
        this.type = type;
        this.union = program.types.kind(type).same(kindUnion);
        this.extent = program.types.kind(type).same(kindArray) ? program.types.size(program.types.extent(type)) : null;
        const fields = program.fieldsOf(type);
        this.count =
            this.extent !== null
                ? 1
                : this.union
                  ? program.types.memberCount(type)
                  : fields === null
                    ? 0
                    : fields.count;
        this.next = 0;
        this.places = this.extent ?? (this.union ? this.count + 1 : this.count);
    }

    child(program: Program): TypeId | null {
        if (this.extent !== null) {
            return program.types.argument(this.type, 0);
        }
        if (this.union) {
            return program.types.member(this.type, this.next);
        }
        const field: Field = fieldAt(program, this.type, this.next);
        return field.content.owned() ? field.type : null;
    }
}

// A missing count has not been visited. One marks an unfinished shape.
// Completed counts start at two to distinguish an empty product.
function measure(
    program: Program,
    root: TypeId,
    flags: mut<Uint32Vector>,
    sizes: mut<Uint32Vector>,
    stack: mut<Measure[]>,
): void {
    if (sizes.at(root.position) !== 0) {
        return;
    }
    sizes.replace(root.position, 1);
    stack.push(new Measure(program, root));
    while (stack.len() !== 0) {
        const top = stack.len() - 1;
        const current = stack[top];
        const index = current.type.position;
        if (current.next === current.count || current.places > inlinePlaces) {
            if (current.places > inlinePlaces) {
                flags.replace(index, 2);
            }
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
                stack.push(new Measure(program, child));
                continue;
            }
            if (saved === 1) {
                // A recursive product needs a managed edge. Prefer the row
                // on that cycle, otherwise separate the current product.
                let cut = index;
                for (let i = stack.len(); i > 0; i -= 1) {
                    if (stack[i - 1].extent !== null) {
                        cut = stack[i - 1].type.position;
                        break;
                    }
                    if (stack[i - 1].type.same(child)) {
                        break;
                    }
                }
                flags.replace(cut, 1);
            } else if (saved > 3) {
                stack[top].places += (current.extent ?? 1) * (saved - 3);
            }
        }
        stack[top].next += 1;
    }
}

// CLR type loading follows a closed generic value field into its
// arguments even if that field stores the elements in an array.
// Keep the ownership cycle decision in the shared contents table.
function recursiveContainer(program: Program, selected: Selection, type: TypeId): boolean {
    const group = selected.contents.group(type);
    if (group === null || identity(program, type)) {
        return false;
    }
    for (let e = selected.contents.first(type); e !== 0; e = selected.contents.next(e)) {
        const field = selected.contents.edge(e);
        if (!field.owned) {
            continue;
        }
        const next = selected.contents.group(field.type);
        if (next === null || next !== group) {
            continue;
        }
        if (!ownStruct(program, field.type) && !program.types.kind(field.type).same(kindUnion)) {
            return true;
        }
    }
    return false;
}

// A saved slice needs a backing array from the creation of its origin.
// The shared loan edges already connect views, fields and direct calls.
function lastingRows(program: Program, selected: Selection, flags: mut<Uint32Vector>, addressed: Addressed): void {
    let origins = zeros(selected.loans.nodes.count());
    let arrays = new Map<uint32, uint32>();
    for (let b: uint32 = 0; b < selected.bodies.count; b += 1) {
        if (!selected.index.body(b)) {
            continue;
        }
        const code = selected.bodies.code(program, b);
        const form = selected.bodies.form(program, b);
        for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
            const slot = new Id<Slot>(i);
            const entry = code.body.slot(slot);
            const kind = program.types.kind(entry.type);
            const node = selected.loans.nodes.slot(b, slot);
            if (kind.same(kindArray)) {
                arrays.set(node, entry.type.position);
            }
            if (!kind.same(kindSlice)) {
                continue;
            }
            if (addressed.elements.contains(program.types.argument(entry.type, 0).position)) {
                origins.replace(node, 1);
            }
            if (form.waits || form.yields || is<CaptureSlot>(entry.role) || isResult(entry)) {
                origins.replace(node, 1);
            }
            for (let edge = selected.loans.firstFrom(node); edge !== 0; edge = selected.loans.nextFrom(edge)) {
                if (selected.loans.edge(edge - 1).to >= selected.loans.nodes.outside) {
                    origins.replace(node, 1);
                }
            }
        }
    }
    selected.loans.towardsOrigins(origins, zeros(selected.loans.edgeCount()));
    for (const row of arrays) {
        if (origins.at(row.key) !== 0) {
            flags.replace(row.value, 1);
        }
    }
}

// A selection owns exactly one table for its checked program. The
// physical payload of an identity object can itself need backing even
// though an occurrence of the object is always a single pointer.
export class ShapeTable {
    readonly addressed: Addressed;
    readonly uses: StorageUses;
    readonly placement: Uint32Vector;
    readonly sizes: Uint32Vector;
    readonly platformEnd: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];

    constructor(program: Program, selected: Selection) {
        this.uses = storage(program, selected);
        let platform = zeros(program.types.count());
        let flags = zeros(program.types.count());
        this.addressed = new Addressed(program, selected);
        lastingRows(program, selected, flags, this.addressed);
        let pending: Measure[] = [];
        let sizes = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (platformOwner(program, type)) {
                platform.replace(i, 1);
            }
            if ((ownStruct(program, type) || kind.same(kindUnion)) && recursiveContainer(program, selected, type)) {
                flags.replace(i, 1);
            }
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (ownStruct(program, type) || kind.same(kindUnion) || kind.same(kindArray)) {
                measure(program, type, flags, sizes, pending);
            }
        }
        // Size-based indirection would break the physical stride.
        for (const id of this.addressed.inline) {
            if (flags.at(id) === 2) {
                flags.replace(id, 0);
            }
        }
        selected.contents.owned().spread(platform);
        this.platformEnd = move(platform);
        this.placement = move(flags);
        this.sizes = move(sizes);
        this.indices = zeros(0);
        this.aggregates = [];
    }
}

export class Shapes {
    readonly program: borrow<Program, program>;
    readonly table: borrow<ShapeTable, table>;
    readonly selected: borrow<Selection, selected>;
    readonly declarations: borrow<Map<string, string>, declarations>;
    readonly owners: borrow<Map<uint32, string>, owners>;
    constructor(
        program: Program,
        table: ShapeTable,
        selected: Selection,
        owners: Map<uint32, string>,
        declarations: Map<string, string>,
    ) {
        this.declarations = declarations;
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

export function fits(shapes: Shapes, element: TypeId, count: uint32): boolean {
    const size = shapes.table.sizes.at(element.position);
    const width: uint32 = size <= 3 || identity(shapes.program, element) ? 1 : size - 2;
    return count <= inlinePlaces / width;
}
