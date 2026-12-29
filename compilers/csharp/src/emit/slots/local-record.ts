import type { Graph } from "@base/order/graph";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import type { TypeRow } from "@types/rows/type-rows";
import { identity } from "../../layout/class.js";
import type { Struct } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Routine } from "../../tree/routine.js";
import {
    Environment,
    Invoke,
    Reference,
    View,
    Widening,
    type Expression,
    type Operand,
} from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

// One closed record has a single representation. A reference field
// cannot occur in an object, another aggregate or a generic container.
function candidate(program: Program, item: Struct): boolean {
    if (item.type.storage() || item.tags.len() !== 0 || item.type.separate) {
        return false;
    }
    if (identity(program, new Id<TypeRow>(item.id))) {
        return false;
    }
    let address = false;
    for (const field of item.fields) {
        if (!field.scalar) {
            return false;
        }
        if (field.address) {
            address = true;
        }
    }
    return address;
}

function nested(program: Program, types: Struct[], names: mut<Set<string>>): void {
    let enclosed = new Set<uint32>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.applied(type)) {
            continue;
        }
        for (let j: uint32 = 0; j < program.types.argumentCount(type); j += 1) {
            enclosed.insert(program.types.argument(type, j).position);
        }
    }
    for (const item of types) {
        if (enclosed.contains(item.id)) {
            names.remove(item.type.keyword);
        }
        for (const field of item.fields) {
            names.remove(field.keyword);
        }
    }
}

function ownedBy(row: Routine, value: Reference, name: string): boolean {
    return !value.constant && row.slots[value.slot].type.keyword === name;
}

function leaves(row: Routine, value: Expression, name: string): boolean {
    if (is<Environment>(value)) {
        for (const cap of value.captures) {
            if (row.slots[cap.source].type.keyword === name) {
                return true;
            }
        }
    }
    if (is<View>(value)) {
        return row.slots[value.source].type.keyword === name;
    }
    if (is<Widening>(value)) {
        return is<Reference>(value.source) && ownedBy(row, value.source, name);
    }
    if (is<Invoke>(value)) {
        for (let i: uint32 = 0; i < value.arguments.len(); i += 1) {
            const arg: borrow<Operand> = value.arguments[i];
            if (!is<Reference>(arg) || !ownedBy(row, arg, name)) {
                continue;
            }
            if (i !== 0 || !value.direct || value.native || arg.fields.len() !== 0) {
                return true;
            }
        }
    }
    return false;
}

function local(row: Routine, name: string): boolean {
    if (row.outcome !== null || row.iterator || row.asyncIterator || row.result.address) {
        return false;
    }
    if (!row.constructs && row.result.keyword === name) {
        return false;
    }
    for (const id of row.inputs) {
        if (row.slots[id].type.keyword === name && (row.receiver === null || row.receiver !== id)) {
            return false;
        }
    }
    for (const id of row.captures) {
        if (row.slots[id].type.keyword === name) {
            return false;
        }
    }
    for (const item of row.nodes) {
        if (!is<Assign>(item)) {
            continue;
        }
        if (leaves(row, item.value, name)) {
            return false;
        }
        const target: borrow<Reference | null> = item.target;
        if (target === null || !target.address || !ownedBy(row, target, name)) {
            continue;
        }
        if (!row.constructs || row.receiver === null || row.receiver !== target.slot || target.fields.len() !== 1) {
            return false;
        }
        if (!is<Reference>(item.value) || item.value.constant || item.value.fields.len() !== 0) {
            return false;
        }
        if (row.slots[item.value.slot].mode !== "ref ") {
            return false;
        }
    }
    return true;
}

function check(tree: Tree, names: mut<Set<string>>): void {
    for (const row of tree.methods) {
        let seen = new Set<string>();
        for (const slot of row.slots) {
            const name = slot.type.keyword;
            if (!names.contains(name) || !seen.insert(name)) {
                continue;
            }
            if (!local(row, name)) {
                names.remove(name);
            }
        }
    }
    for (const table of tree.dispatches) {
        for (const receiver of table.receivers) {
            names.remove(receiver.type.keyword);
        }
        for (const input of table.inputs) {
            names.remove(input.type.keyword);
        }
        names.remove(table.result.keyword);
    }
    for (const adapter of tree.adapters) {
        for (const input of adapter.inputs) {
            names.remove(input.type.keyword);
        }
        names.remove(adapter.result.type.keyword);
    }
}

export function recordCandidates(program: Program, tree: Tree, types: Struct[]): Set<string> {
    let names = new Set<string>();
    for (const item of types) {
        if (candidate(program, item)) {
            names.insert(item.type.keyword);
        }
    }
    if (names.len() !== 0) {
        nested(program, types, names);
    }
    if (names.len() !== 0) {
        check(tree, names);
    }
    return move(names);
}

// All uses of a product share a representation. A requirement for
// managed storage at any use must reach every constructor input.
export function connectRecords(
    tree: Tree,
    names: Set<string>,
    starts: uint32[],
    edges: mut<Graph>,
): Map<string, uint32> {
    let products = new Map<string, uint32>();
    if (names.len() === 0) {
        return move(products);
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const row: borrow<Routine> = tree.methods[i];
        for (let j: uint32 = 0; j < row.slots.len(); j += 1) {
            const name = row.slots[j].type.keyword;
            if (!names.contains(name)) {
                continue;
            }
            const first = products.get(name);
            if (first === null) {
                products.set(name, starts[i] + j);
            } else {
                edges.connect(first, starts[i] + j);
                edges.connect(starts[i] + j, first);
            }
        }
    }
    return move(products);
}

export function localRecords(
    tree: mut<Tree>,
    types: mut<Struct[]>,
    products: Map<string, uint32>,
    held: Uint32Vector,
): void {
    if (products.len() === 0) {
        return;
    }
    for (let i: uint32 = 0; i < types.len(); i += 1) {
        const first = products.get(types[i].type.keyword);
        if (first !== null && held.at(first) === 0) {
            types[i].stack = true;
        }
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        let row: mut<Routine> = tree.methods[i];
        for (let j: uint32 = 0; j < row.slots.len(); j += 1) {
            const first = products.get(row.slots[j].type.keyword);
            if (first !== null && held.at(first) === 0) {
                row.slots[j].type.stackOnly = true;
            }
        }
    }
}
