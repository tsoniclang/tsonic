import {
    rolePointerAddress,
    rolePointerCopyPrefix,
    rolePointerOffset,
    rolePointerRead,
    rolePointerWrite,
} from "@source/facts";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import {
    kindArray,
    kindFloat64,
    kindInt64,
    kindUInt64,
    kindInt128,
    kindUInt128,
    kindFloat32,
    kindInt32,
    kindUInt32,
    kindChar,
    kindInt8,
    kindUInt8,
    type Kind,
} from "@types/domains/domains";
import { fieldAt, fieldRun, ownStruct, identity } from "./class.js";
import { armType } from "./shape.js";
import type { Layout } from "./layout.js";
import { type Adapter, PlainRow } from "../tree/binding.js";
import type { Placement, Struct } from "../tree/item.js";

function width(kind: Kind): uint32 {
    if (kind.same(kindInt128) || kind.same(kindUInt128)) {
        return 16;
    }
    if (kind.same(kindInt8) || kind.same(kindUInt8)) {
        return 1;
    }
    if (kind.same(kindInt32) || kind.same(kindUInt32) || kind.same(kindChar) || kind.same(kindFloat32)) {
        return 4;
    }
    if (kind.same(kindInt64) || kind.same(kindUInt64) || kind.same(kindFloat64)) {
        return 8;
    }
    return 2;
}

// Closed records use the generated field names and the checked field order.
// The storage selected for the managed value never supplies a native stride.
function describe(layout: Layout, types: Struct[], indices: Map<uint32, uint32>, key: uint32): PlainRow | null {
    const id = new Id<TypeRow>(key);
    const kind = layout.shapes.program.types.kind(id);
    const type = armType(layout.shapes, id);
    let row = new PlainRow(key, type.keyword);
    if (kind.numeric()) {
        if (!type.scalar) {
            return null;
        }
        row.leaf = true;
        row.alignment = width(kind);
    } else if (kind.same(kindArray)) {
        const count = layout.shapes.program.types.size(layout.shapes.program.types.extent(id));
        if (count === null) {
            return null;
        }
        row.count = count;
        row.inline = !type.inlineStorage.isEmpty();
        if (layout.shapes.table.addressed.inline.contains(key) && !row.inline) {
            return null;
        }
        row.children.push(layout.shapes.program.types.argument(id, 0).position);
    } else {
        const index = indices.get(key);
        if (index === null || !ownStruct(layout.shapes.program, id) || identity(layout.shapes.program, id)) {
            return null;
        }
        const item: borrow<Struct> = types[index];
        const fields = fieldRun(layout.shapes.program, id);
        const placement: borrow<Placement | null> = item.placement;
        if (placement !== null) {
            // A packed product is one unmanaged value. Never form a typed
            // pointer to a field which may start at an odd byte offset.
            row.leaf = true;
            row.alignment = placement.alignment;
            row.stride = placement.size;
            return move(row);
        }
        if (item.names.len() !== fields.count || item.alignment > 8) {
            return null;
        }
        if (layout.shapes.table.addressed.inline.contains(key) && (item.type.separate || item.alignment > 1)) {
            return null;
        }
        row.alignment = item.alignment;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = fieldAt(layout.shapes.program, id, i);
            if (!field.content.owned()) {
                return null;
            }
            row.names.push(item.names[i]);
            row.children.push(field.type.position);
        }
    }
    return move(row);
}

// Give only the operations actually reached by the program to each element.
function demand(rows: mut<PlainRow[]>, at: Map<uint32, uint32>, root: uint32, read: boolean): void {
    let pending: uint32[] = [root];
    while (pending.len() !== 0) {
        const next = pending.pop();
        if (next === null) {
            break;
        }
        let row: mut<PlainRow> = rows[at[next]];
        if (read ? row.read : row.write) {
            continue;
        }
        if (read) {
            row.read = true;
        } else {
            row.write = true;
        }
        if (row.count === null || row.count !== 0) {
            for (const child of row.children) {
                pending.push(child);
            }
        }
    }
}

export function plainRows(layout: Layout, types: Struct[], adapters: Adapter[]): PlainRow[] | null {
    let pending: uint32[] = [];
    for (const row of adapters) {
        if (
            rolePointerAddress.same(row.role) ||
            rolePointerCopyPrefix.same(row.role) ||
            rolePointerOffset.same(row.role) ||
            rolePointerRead.same(row.role) ||
            rolePointerWrite.same(row.role)
        ) {
            pending.push(row.values[0]);
        }
    }
    let rows: PlainRow[] = [];
    if (pending.len() === 0) {
        return move(rows);
    }
    let indices = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < types.len(); i += 1) {
        indices.set(types[i].id, i);
    }
    let at = new Map<uint32, uint32>();
    while (pending.len() !== 0) {
        const key = pending.pop();
        if (key === null) {
            break;
        }
        if (at.containsKey(key)) {
            continue;
        }
        const item = describe(layout, types, indices, key);
        if (item === null) {
            return null;
        }
        at.set(key, rows.len());
        for (const child of item.children) {
            pending.push(child);
        }
        rows.push(move(item));
    }
    for (const row of adapters) {
        if (!rolePointerRead.same(row.role) && !rolePointerWrite.same(row.role)) {
            continue;
        }
        demand(rows, at, row.values[0], rolePointerRead.same(row.role));
    }
    return move(rows);
}
