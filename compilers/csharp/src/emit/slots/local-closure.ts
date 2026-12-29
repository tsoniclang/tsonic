import type { Alternatives } from "../../layout/view.js";
import {
    Environment,
    Invoke,
    Reference,
    View,
    Widening,
    type Expression,
    type Operand,
} from "../../tree/expression.js";
import { Assign, type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { uses } from "./places.js";

// The shared Stays proof supplies the activation lifetime. In addition
// require a single producer all the way to each use as a callee.
function simple(value: Reference): boolean {
    return (
        !value.constant &&
        !value.take &&
        !value.retain &&
        !value.lend &&
        value.arm === null &&
        value.fields.len() === 0 &&
        !value.address
    );
}

function holders(row: Routine, root: uint32): Set<uint32> {
    let slots = new Set<uint32>();
    slots.insert(root);
    let changed = true;
    while (changed) {
        changed = false;
        for (const item of row.nodes) {
            if (!is<Assign>(item) || !is<Reference>(item.value)) {
                continue;
            }
            const to: borrow<Reference | null> = item.target;
            const from: borrow<Reference> = item.value;
            if (to === null || !simple(to) || !simple(from)) {
                continue;
            }
            if (slots.contains(from.slot) && slots.insert(to.slot)) {
                changed = true;
            }
        }
    }
    return move(slots);
}

function direct(call: Invoke, slots: Set<uint32>): boolean {
    const callee: borrow<Operand | null> = call.callee;
    if (!is<Reference>(callee) || !simple(callee) || !slots.contains(callee.slot)) {
        return false;
    }
    if (call.native || call.slot !== null) {
        return false;
    }
    for (const input of call.arguments) {
        if (is<Reference>(input) && !input.constant && slots.contains(input.slot)) {
            return false;
        }
    }
    return true;
}

function confined(row: Routine, origin: uint32, slots: Set<uint32>): boolean {
    for (const id of slots) {
        const slot = row.slots[id];
        if (slot.type.keyword !== "global::Tsonic.Runtime.Binding" || slot.captured || row.nativeSlots.contains(id)) {
            return false;
        }
        for (const input of row.inputs) {
            if (input === id) {
                return false;
            }
        }
    }
    let seen = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        if (i === origin) {
            continue;
        }
        const item: borrow<Statement> = row.nodes[i];
        uses(seen, i, item);
        let touches = false;
        for (const id of slots) {
            if (seen.containsKey(id) && seen[id] === i) {
                touches = true;
            }
        }
        if (!touches) {
            continue;
        }
        if (!is<Assign>(item) || item.install) {
            return false;
        }
        const value: borrow<Expression> = item.value;
        const target: borrow<Reference | null> = item.target;
        if (is<Invoke>(value) && direct(value, slots)) {
            if (target !== null && slots.contains(target.slot)) {
                return false;
            }
            continue;
        }
        if (!is<Reference>(value) || !simple(value) || !slots.contains(value.slot)) {
            return false;
        }
        if (target === null || !simple(target) || !slots.contains(target.slot)) {
            return false;
        }
    }
    return true;
}

function eligible(row: Routine, value: Environment): boolean {
    if (value.local === null || value.releases) {
        return false;
    }
    let loan = false;
    for (const cap of value.captures) {
        if (cap.take || !row.slots[cap.source].type.scalar) {
            return false;
        }
        if (cap.loan) {
            loan = true;
        }
    }
    return loan;
}

// A body capable of passing a captured place on for retention still
// needs the ordinary managed environment. Scalar work and scalar
// returns can use the caller's locations directly.
function leaf(row: Routine): boolean {
    if (row.outcome !== null || row.result.address || row.result.view || row.iterator || row.asyncIterator) {
        return false;
    }
    for (const item of row.nodes) {
        if (!is<Assign>(item)) {
            continue;
        }
        const target: borrow<Reference | null> = item.target;
        if (target !== null && target.address) {
            return false;
        }
        const source: borrow<Expression> = item.value;
        if (is<Environment | Invoke | View | Widening>(source)) {
            return false;
        }
        if (is<Reference>(source) && (source.lend || source.arm !== null)) {
            return false;
        }
    }
    return true;
}

function install(row: mut<Routine>, slots: Set<uint32>, index: uint32, method: uint32): void {
    let type = new Type(`M0.E${method}`);
    type.stackOnly = true;
    for (const id of slots) {
        row.slots[id].type = type;
    }
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        let item: mut<Statement> = row.nodes[i];
        if (!is<Assign>(item)) {
            continue;
        }
        if (i === index && is<Environment>(item.value)) {
            const local = item.value.local;
            if (local !== null) {
                row.cells.remove(local);
            }
            item.value.stack = true;
        }
        if (!is<Invoke>(item.value) || !direct(item.value, slots)) {
            continue;
        }
        item.value.direct = true;
        item.value.method = method;
    }
}

export function localClosures(tree: mut<Tree>, choices: mut<Alternatives>): void {
    let positions = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        positions.set(tree.methods[i].method, i);
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (tree.methods[i].outcome !== null || tree.methods[i].iterator || tree.methods[i].asyncIterator) {
            continue;
        }
        if (tree.methods[i].cells.len() === 0) {
            continue;
        }
        for (let j: uint32 = 0; j < tree.methods[i].nodes.len(); j += 1) {
            const site: borrow<Statement> = tree.methods[i].nodes[j];
            if (!is<Assign>(site) || site.install || !is<Environment>(site.value)) {
                continue;
            }
            const target: borrow<Reference | null> = site.target;
            if (target === null || !simple(target) || !eligible(tree.methods[i], site.value)) {
                continue;
            }
            const method = site.value.method;
            const body = positions.get(method);
            if (body === null || !leaf(tree.methods[body])) {
                continue;
            }
            const slots = holders(tree.methods[i], target.slot);
            if (!confined(tree.methods[i], j, slots)) {
                continue;
            }
            install(tree.methods[i], slots, j, method);
            tree.methods[body].stackEnvironment = true;
            choices.stack.insert(method);
        }
    }
}
