import type { Id } from "@base/identity/id";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Binding } from "../tree/binding.js";
import type { Run } from "../tree/run.js";
import { Literal } from "../tree/literal.js";
import { decimal } from "../platform/format.js";
import { binding } from "./names.js";
import type { Writer } from "./writer.js";
import {
    Address,
    Cloned,
    Common,
    Element,
    type Expression,
    Extract,
    Field,
    Lent,
    Load,
    Matches,
    Method,
    Payload,
    Receiver,
    Remap,
    Variable,
} from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";

// A place must stay a place through its final field, borrow or store.
// Wrapping only the dereference in a block would move the owner.
export function rawPlace(tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressions.at(id);
    if (is<Load>(row)) {
        if (row.safe) {
            return scope(tree, row.pointer);
        }
        const base = tree.expressions.at(row.pointer);
        return !is<Variable>(base) || !tree.reference(base.name);
    }
    if (is<Field>(row)) {
        return rawPlace(tree, row.object);
    }
    if (is<Lent>(row)) {
        return rawPlace(tree, row.value);
    }
    if (is<Variable>(row)) {
        const capture = tree.bindings.at(row.name).capture;
        return capture !== null && !tree.reference(capture.receiver);
    }
    if (is<Receiver>(row)) {
        return row.step;
    }
    if (is<Extract>(row)) {
        return !row.consume;
    }
    if (is<Element>(row)) {
        return rawPlace(tree, row.list);
    }
    return is<Common>(row) || is<Payload>(row);
}

export function scope(tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressions.at(id);
    if (is<Address>(row)) {
        const place = tree.expressions.at(row.place);
        if (!row.reference && is<Load>(place) && !place.safe) {
            return scope(tree, place.pointer);
        }
        return rawPlace(tree, row.place);
    }
    if (is<Cloned>(row)) {
        return rawPlace(tree, row.value);
    }
    if (is<Matches>(row)) {
        return rawPlace(tree, row.value);
    }
    if (is<Method>(row)) {
        return rawPlace(tree, row.value);
    }
    if (is<Remap>(row)) {
        return rawPlace(tree, row.value);
    }
    return rawPlace(tree, id);
}

// Reuse a raw pointer without changing the type or lifetime of a Rust
// reference. A captured or manually stored value still needs a projection.
export function forwarded(tree: Tree, id: Id<Expression>): Id<Expression> | null {
    const address = tree.expressions.at(id);
    if (!is<Address>(address) || address.reference) {
        return null;
    }
    const place = tree.expressions.at(address.place);
    if (!is<Load>(place) || place.safe) {
        return null;
    }
    const pointer = tree.expressions.at(place.pointer);
    if (!is<Variable>(pointer) || tree.reference(pointer.name)) {
        return null;
    }
    const binding = tree.bindings.at(pointer.name);
    if (binding.manual || binding.capture !== null) {
        return null;
    }
    return place.pointer;
}

// A full read needs no parentheses. A place that continues with a
// projection still uses the parenthesized dereference in plain.
export function readReference(out: mut<Writer>, tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressions.at(id);
    if (!is<Load>(row) || row.safe) {
        return false;
    }
    const base = tree.expressions.at(row.pointer);
    if (!is<Variable>(base) || (!out.access && !tree.reference(base.name))) {
        return false;
    }
    out.text("*");
    out.text(binding(tree, base.name));
    return true;
}

function fixedElement(tree: Tree, run: Run<Expression>, i: uint32): Element | null {
    const input = tree.expressions.at(tree.expressions.item(run, i));
    if (!is<Address>(input) || !input.mutable || !input.reference) {
        return null;
    }
    const item = tree.expressions.at(input.place);
    if (!is<Element>(item) || item.premise !== null || !is<Literal>(tree.expressions.at(item.index))) {
        return null;
    }
    if (!item.fixed && tree.joint.lookup(tree.expressions.item(run, i).position, 0) === null) {
        return null;
    }
    return item;
}

function fixedRoot(tree: Tree, run: Run<Expression>, i: uint32): Id<Binding> | null {
    const item = fixedElement(tree, run, i);
    if (item === null) {
        return null;
    }
    const owner = tree.expressions.at(item.list);
    if (is<Load>(owner) && !owner.safe) {
        const input = tree.expressions.at(owner.pointer);
        if (is<Variable>(input) && tree.reference(input.name)) {
            return input.name;
        }
    }
    if (!is<Variable>(owner)) {
        return null;
    }
    const slot = tree.bindings.at(owner.name);
    return !slot.manual && slot.capture === null ? owner.name : null;
}

function argumentName(out: mut<Writer>, i: uint32): void {
    out.text("element");
    out.text(decimal(i));
}

// Only reference operands already placed together at this call qualify.
// A group is identified by its first argument plus one.
export function groupElements(out: mut<Writer>, tree: Tree, run: Run<Expression>): Uint32Vector | null {
    if (run.count < 2) {
        return null;
    }
    let groups: Uint32Vector | null = null;
    for (let i: uint32 = 0; i + 1 < run.count; i += 1) {
        if (groups !== null && groups.at(i) !== 0) {
            continue;
        }
        const root = fixedRoot(tree, run, i);
        if (root === null) {
            continue;
        }
        for (let j = i + 1; j < run.count; j += 1) {
            const next = fixedRoot(tree, run, j);
            if (next === null || !next.same(root)) {
                continue;
            }
            if (groups === null) {
                groups = zeros(run.count);
            }
            groups.replace(i, i + 1);
            groups.replace(j, i + 1);
        }
    }
    if (groups !== null) {
        out.text("{ ");
        for (let i: uint32 = 0; i < run.count; i += 1) {
            if (groups.at(i) === 0) {
                continue;
            }
            out.text("let ");
            argumentName(out, i);
            out.text("; ");
        }
    }
    return move(groups);
}

export function groupedElement(
    out: mut<Writer>,
    tree: Tree,
    run: Run<Expression>,
    groups: Uint32Vector,
    i: uint32,
): void {
    if (groups.at(i) !== i + 1) {
        return argumentName(out, i);
    }
    const root = fixedRoot(tree, run, i);
    if (root === null) {
        throw new Error("Missing fixed array");
    }
    out.text("{ [");
    for (let j = i; j < run.count; j += 1) {
        if (groups.at(j) !== i + 1) {
            continue;
        }
        if (j !== i) {
            out.text(", ");
        }
        argumentName(out, j);
    }
    out.text("] = ");
    out.text(binding(tree, root));
    out.text(".get_disjoint_mut([");
    for (let j = i; j < run.count; j += 1) {
        if (groups.at(j) !== i + 1) {
            continue;
        }
        const item = fixedElement(tree, run, j);
        if (item === null) {
            throw new Error("Missing fixed element");
        }
        const index = tree.expressions.at(item.index);
        if (!is<Literal>(index)) {
            throw new Error("Missing checked index");
        }
        if (j !== i) {
            out.text(", ");
        }
        out.text(decimal(index.bits.word3));
        out.text("usize");
    }
    out.text(']).expect("verified disjoint indices"); ');
    argumentName(out, i);
    out.text(" }");
}
