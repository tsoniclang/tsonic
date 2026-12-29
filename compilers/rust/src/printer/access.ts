import { PairIndex } from "@base/identity/pair-index";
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
    let owner = tree.expressions.at(item.list);
    while (is<Element>(owner)) {
        if (!owner.fixed || owner.packed || owner.premise !== null || !is<Literal>(tree.expressions.at(owner.index))) {
            return null;
        }
        owner = tree.expressions.at(owner.list);
    }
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

function part(out: mut<Writer>, level: uint32, first: uint32): void {
    out.text("ts0_element");
    out.text(decimal(level));
    out.text("_");
    out.text(decimal(first));
}

// Make one path per operand, from the innermost position back to the root.
function indices(tree: Tree, run: Run<Expression>, first: uint32, groups: Uint32Vector): PairIndex {
    let paths = new PairIndex();
    for (let i = first; i < run.count; i += 1) {
        if (groups.at(i) !== first + 1) {
            continue;
        }
        const item = fixedElement(tree, run, i);
        if (item === null) {
            throw new Error("Missing checked element");
        }
        let node: Expression = item;
        let depth: uint32 = 0;
        while (is<Element>(node)) {
            const index = tree.expressions.at(node.index);
            if (!is<Literal>(index)) {
                throw new Error("Missing checked position");
            }
            depth += 1;
            paths.insert(i, depth, index.bits.word3);
            node = tree.expressions.at(node.list);
        }
        paths.insert(i, 0, depth);
    }
    return move(paths);
}

function split(out: mut<Writer>, root: string, level: uint32, parent: uint32, children: PairIndex): void {
    out.text("let [");
    for (let i: uint32 = 0; i < children.count(); i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        part(out, level, children.valueAt(i));
    }
    out.text("] = ");
    if (level === 0) {
        out.text(root);
    } else {
        part(out, level - 1, parent);
    }
    out.text(".get_disjoint_mut([");
    for (let i: uint32 = 0; i < children.count(); i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text(decimal(children.leftAt(i)));
        out.text("usize");
    }
    out.text(']).expect("verified disjoint indices"); ');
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
    const paths = indices(tree, run, i, groups);
    let parents = zeros(run.count);
    for (let j = i; j < run.count; j += 1) {
        if (groups.at(j) === i + 1) {
            parents.replace(j, i + 1);
        }
    }
    out.text("{ ");
    // Equal outer indices share a single loan until the first differing step.
    for (let level: uint32 = 0; ; level += 1) {
        let next = zeros(run.count);
        let more = false;
        for (let parent = i; parent < run.count; parent += 1) {
            if (parents.at(parent) !== parent + 1) {
                continue;
            }
            let children = new PairIndex();
            for (let j = parent; j < run.count; j += 1) {
                if (parents.at(j) !== parent + 1) {
                    continue;
                }
                const depth = paths.lookup(j, 0);
                if (depth === null || depth <= level) {
                    throw new Error("Incomplete checked path");
                }
                const index = paths.lookup(j, depth - level);
                if (index === null) {
                    throw new Error("Missing checked index");
                }
                const previous = children.insert(index, 0, j);
                if (depth > level + 1) {
                    next.replace(j, (previous ?? j) + 1);
                    more = true;
                }
            }
            split(out, binding(tree, root), level, parent, children);
            for (let j: uint32 = 0; j < children.count(); j += 1) {
                const leaf = children.valueAt(j);
                if (next.at(leaf) === 0) {
                    argumentName(out, leaf);
                    out.text(" = ");
                    part(out, level, leaf);
                    out.text("; ");
                }
            }
        }
        if (!more) {
            break;
        }
        parents = move(next);
    }
    argumentName(out, i);
    out.text(" }");
}
