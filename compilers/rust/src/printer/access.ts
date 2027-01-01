import { PairIndex } from "@base/identity/pair-index";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import {
    type borrow,
    Error,
    is,
    move,
    type ImplicitlyCopyable,
    type mut,
    type uint32,
    type origins,
    type owned,
} from "@platform/core";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Binding } from "../tree/binding.js";
import type { Run } from "../tree/run.js";
import { Literal } from "../tree/literal.js";
import { decimal, concat } from "../platform/format.js";
import { binding, closeVariant, openVariant, pattern } from "./names.js";
import type { Writer } from "./writer.js";
import {
    Address,
    Element,
    type Expression,
    type Part,
    Field,
    Load,
    Variable,
    Common,
    Extract,
    Matches,
    Optional,
    Payload,
} from "../tree/expression.js";
import type { HeldPart } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";

function fixedElement(tree: Tree, run: Run<Expression>, i: uint32): Element | null {
    const input = tree.expressionAt(tree.expressions.item(run, i));
    if (!is<Address>(input) || !input.mutable) {
        return null;
    }
    const item = tree.expressionAt(input.place);
    if (!is<Element>(item) || !is<Literal>(tree.expressionAt(item.index))) {
        return null;
    }
    if (tree.joint.lookup(tree.expressions.item(run, i).position, 0) === null) {
        return null;
    }
    return item;
}

function fixedRoot(tree: Tree, run: Run<Expression>, i: uint32): Id<Binding> | null {
    const item = fixedElement(tree, run, i);
    if (item === null) {
        return null;
    }
    let owner = tree.expressionAt(item.list);
    while (is<Element>(owner)) {
        if (!owner.fixed || owner.packed || !is<Literal>(tree.expressionAt(owner.index))) {
            return null;
        }
        owner = tree.expressionAt(owner.list);
    }
    if (is<Load>(owner)) {
        const input = tree.expressionAt(owner.pointer);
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
        const grant = tree.joint.lookup(tree.expressions.item(run, i).position, 0);
        if (grant === null) {
            continue;
        }
        for (let j = i + 1; j < run.count; j += 1) {
            const sibling = tree.joint.lookup(tree.expressions.item(run, j).position, 0);
            if (sibling === null || sibling !== grant) {
                continue;
            }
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
            const index = tree.expressionAt(node.index);
            if (!is<Literal>(index)) {
                throw new Error("Missing checked position");
            }
            depth += 1;
            paths.insert(i, depth, index.bits.word3);
            node = tree.expressionAt(node.list);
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

export function absentSubject(tree: Tree, test: Expression): Id<Expression> | null {
    if (!is<Matches>(test)) {
        return null;
    }
    const tags = test.tags;
    if (is<boolean>(tags) || tags.count !== 1) {
        return null;
    }
    const tag = tree.tags.at(tree.tags.item(tags, 0));
    return tag.path === "" ? test.value : null;
}

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>) => void;

// A place below an arm of a union is one match whose pattern ends at the place.
export class ArmPrinter {
    private readonly expression: origins<Print, expression>;
    constructor(expression: owned<Print>) {
        this.expression = move(expression);
    }

    selection(out: mut<Writer>, tree: Tree, id: Id<Expression>, row: Matches | Extract): void {
        if (is<Matches>(row)) {
            const tags = row.tags;
            if (is<boolean>(tags)) {
                const operand = tree.expressionAt(row.value);
                if (is<Optional>(operand) && operand.value === null) {
                    return out.text(tags ? "true" : "false");
                }
                out.text("{ let _ = &");
                this.expression(out, tree, row.value);
                out.text(tags ? "; true }" : "; false }");
                return;
            }
            out.text("matches!(");
            const argumentsGroup = out.parts.begin(out.depth, "");
            this.expression(out, tree, row.value);
            out.parts.separator();
            const group = out.parts.begin(out.depth, null);
            for (let i: uint32 = 0; i < tags.count; i += 1) {
                if (i !== 0) {
                    out.parts.infix("|");
                }
                pattern(out, tree.tags.at(tree.tags.item(tags, i)), false);
            }
            out.parts.end(group, "", null);
            out.parts.end(argumentsGroup, "", "");
            out.text(")");
            return;
        }
        if (!row.consume) {
            return this.place(out, tree, id);
        }
        out.text(row.boxed ? "(match " : "match ");
        this.expression(out, tree, row.value);
        const arms = beginArms(out);
        pattern(out, row.tag, true);
        out.text(" => ");
        out.text(row.tag.word);
        endArms(out, arms, false, false);
        if (row.boxed) {
            out.text(").into_inner()");
        }
    }

    // The outermost arm that a pattern reaches from this place. Every step between them is part of the pattern.
    private outermost(tree: Tree, id: Id<Expression>): Id<Expression> | null {
        let found: Id<Expression> | null = null;
        let at = id;
        while (true) {
            const row = tree.expressionAt(at);
            if (is<Field>(row)) {
                if (row.structure === null) {
                    return found;
                }
                at = row.object;
            } else if (is<Extract>(row) && !row.consume) {
                // Nothing continues a pattern into a block.
                if (row.boxed && !at.same(id)) {
                    return found;
                }
                found = at;
                at = row.value;
            } else if (is<Payload>(row)) {
                if (row.boxed && !at.same(id)) {
                    return found;
                }
                found = at;
                at = row.owner;
            } else if (is<Common>(row)) {
                if (!nameable(tree, row)) {
                    return found;
                }
                found = at;
                at = row.owner;
            } else {
                return found;
            }
        }
    }

    reaches(tree: Tree, id: Id<Expression>): boolean {
        return this.outermost(tree, id) !== null;
    }

    // The place itself without a loan, or a shared or changing loan of it.
    reach(out: mut<Writer>, tree: Tree, id: Id<Expression>, loan: boolean | null): boolean {
        const first = this.outermost(tree, id);
        if (first === null) {
            return false;
        }
        const write = loan ?? changing(tree, id);
        const whole = tree.expressionAt(first);
        if (
            !write &&
            first.same(id) &&
            is<Payload>(whole) &&
            !whole.boxed &&
            is<Variable>(tree.expressionAt(whole.owner))
        ) {
            if (loan === null) {
                out.text("*");
            }
            this.expression(out, tree, whole.owner);
            out.text(".as_ref().unwrap()");
            return true;
        }
        out.text(loan === null ? "*(match " : "match ");
        const place = this.scrutinee(out, tree, armOwner(tree, first), write);
        const arms = beginArms(out);
        const last = tree.expressionAt(id);
        const word = armBinding(tree, id);
        projection(out, tree, id, first, place ? concat(write ? "ref mut " : "ref ", word) : word);
        const boxed = is<Extract>(last) ? last.boxed : is<Payload>(last) && last.boxed;
        out.text(boxed ? (write ? " => &mut **" : " => &**") : " => ");
        out.text(word);
        const fields = fieldsOnly(tree, id, first);
        endArms(out, arms, fields && is<Common>(whole) && whole.exhaustive, fields && is<Payload>(whole));
        if (loan === null) {
            out.text(")");
        }
        return true;
    }

    place(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
        const row = tree.expressionAt(id);
        if (!this.reach(out, tree, id, null) && is<Common>(row)) {
            this.common(out, tree, row);
        }
    }

    // One match lends every part of a held arm under its own name.
    held(out: mut<Writer>, tree: Tree, parts: Run<HeldPart>): void {
        const single = tree.heldParts.at(tree.heldParts.item(parts, 0));
        out.text(parts.count === 1 ? "let " : "let (");
        let write = false;
        let names = "";
        for (let i: uint32 = 0; i < parts.count; i += 1) {
            const part = tree.heldParts.at(tree.heldParts.item(parts, i));
            names = concat(names, concat(i === 0 ? "" : ", ", binding(tree, part.name)));
            write = write || part.write;
        }
        out.text(names);
        if (parts.count === 1) {
            out.text(" = ");
            this.reach(out, tree, single.place, single.write);
            return;
        }
        out.text(") = match ");
        const arm = armOf(tree, single.place);
        const first = this.outermost(tree, arm) ?? arm;
        const place = this.scrutinee(out, tree, armOwner(tree, first), write);
        const arms = beginArms(out);
        projection(out, tree, arm, first, new HeldFields(parts, place));
        out.text(concat(" => (", concat(names, ")")));
        endArms(out, arms, false, first.same(arm) && is<Payload>(tree.expressionAt(first)));
    }

    // A place keeps its other parts free. A value is lent, and the pattern binds by default.
    private scrutinee(out: mut<Writer>, tree: Tree, owner: Id<Expression>, write: boolean): boolean {
        const row = tree.expressionAt(owner);
        const place = is<Variable | Load | Field | Element>(row);
        if (!place) {
            out.text(write ? "&mut " : "&");
        } else if (tree.isReference(owner)) {
            out.text("*");
        }
        this.expression(out, tree, owner);
        return place;
    }

    // An arm of a union of loans holds a reference, and a block has no pattern.
    private common(out: mut<Writer>, tree: Tree, row: Common): void {
        out.text("*(match ");
        const place = this.scrutinee(out, tree, row.owner, row.write);
        const arms = beginArms(out);
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            if (i !== 0) {
                out.parts.separator();
            }
            const field = tree.projections.at(tree.projections.item(row.fields, i));
            const word: borrow<string> = field.tag.word;
            openVariant(out, field.tag);
            out.text(place ? concat(row.write ? "ref mut " : "ref ", word) : word);
            closeVariant(out, field.tag);
            out.text(row.write ? " => &mut " : " => &");
            out.text(word);
            out.text(".");
            out.text(field.name);
        }
        endArms(out, arms, row.exhaustive, false);
        out.text(")");
    }
}

function armBinding(tree: Tree, id: Id<Expression>): string {
    const row = tree.expressionAt(id);
    if (is<Field>(row)) {
        return row.name;
    }
    if (is<Extract>(row)) {
        return row.tag.word;
    }
    if (is<Payload>(row)) {
        return row.word;
    }
    if (is<Common>(row) && row.fields.count !== 0) {
        return tree.projections.at(tree.projections.item(row.fields, 0)).name;
    }
    throw new Error("Missing Rust projection binding");
}

function nameable(tree: Tree, row: Common): boolean {
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field = tree.projections.at(tree.projections.item(row.fields, i));
        if (field.boxed || field.structure === null) {
            return false;
        }
    }
    return true;
}

// The access that the nearest arm was selected for.
function changing(tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressionAt(id);
    if (is<Field>(row)) {
        return changing(tree, row.object);
    }
    if (is<Extract>(row)) {
        return row.write;
    }
    return is<Payload>(row) ? row.write : is<Common>(row) && row.write;
}

function armOwner(tree: Tree, id: Id<Expression>): Id<Expression> {
    const row = tree.expressionAt(id);
    if (is<Extract>(row)) {
        return row.value;
    }
    if (is<Payload>(row)) {
        return row.owner;
    }
    if (is<Common>(row)) {
        return row.owner;
    }
    throw new Error("Expected an arm");
}

function fieldsOnly(tree: Tree, id: Id<Expression>, first: Id<Expression>): boolean {
    if (id.same(first)) {
        return true;
    }
    const row = tree.expressionAt(id);
    return is<Field>(row) && fieldsOnly(tree, row.object, first);
}

// The arm that selects this place through fields alone.
function armOf(tree: Tree, id: Id<Expression>): Id<Expression> {
    const row = tree.expressionAt(id);
    return is<Field>(row) ? armOf(tree, row.object) : id;
}

function depth(tree: Tree, id: Id<Expression>): uint32 {
    const row = tree.expressionAt(id);
    return is<Field>(row) ? depth(tree, row.object) + 1 : 0;
}

// The field of this place at this distance from the arm.
function fieldAt(tree: Tree, id: Id<Expression>, level: uint32): Field {
    let at = id;
    for (let i = depth(tree, id); i !== level + 1; i -= 1) {
        at = fieldRow(tree, at).object;
    }
    return fieldRow(tree, at);
}

function fieldRow(tree: Tree, id: Id<Expression>): Field {
    const row = tree.expressionAt(id);
    if (!is<Field>(row)) {
        throw new Error("Expected a field below an arm");
    }
    return row;
}

function beginArms(out: mut<Writer>): uint32 {
    out.text(" {");
    return out.parts.arms(out.depth);
}

function endArms(out: mut<Writer>, arms: uint32, exhaustive: boolean, option: boolean): void {
    if (!exhaustive) {
        out.parts.separator();
        out.text(option ? "None => unreachable!()" : "_ => unreachable!()");
    }
    out.parts.end(arms, " ", ",");
    out.text("}");
}

class HeldFields implements ImplicitlyCopyable {
    readonly parts: Run<HeldPart>;
    readonly place: boolean;
    constructor(parts: Run<HeldPart>, place: boolean) {
        this.parts = parts;
        this.place = place;
    }
}

// The place points to its parent. Print from the tested arm inwards so
// each path is resolved by the import planner before measuring the pattern.
function projection(
    out: mut<Writer>,
    tree: Tree,
    id: Id<Expression>,
    first: Id<Expression>,
    leaf: string | HeldFields,
): void {
    let path = new IdList<Expression>();
    let current = id;
    while (true) {
        path.append(current);
        if (current.same(first)) {
            break;
        }
        const row = tree.expressionAt(current);
        current = is<Field>(row) ? row.object : armOwner(tree, current);
    }
    nested(out, tree, path, path.count(), leaf);
}

function nested(
    out: mut<Writer>,
    tree: Tree,
    path: IdList<Expression>,
    count: uint32,
    leaf: string | HeldFields,
): void {
    if (count === 0) {
        if (is<string>(leaf)) {
            return out.text(leaf);
        }
        let all = new IdList<HeldPart>();
        for (let i: uint32 = 0; i < leaf.parts.count; i += 1) {
            all.append(tree.heldParts.item(leaf.parts, i));
        }
        return partsPattern(out, tree, all, leaf.place, 0);
    }
    const remaining = count - 1;
    const row = tree.expressionAt(path.at(remaining));
    if (is<Extract>(row)) {
        openVariant(out, row.tag);
        nested(out, tree, path, remaining, leaf);
        closeVariant(out, row.tag);
    } else if (is<Payload>(row)) {
        out.text("Some(");
        nested(out, tree, path, remaining, leaf);
        out.text(")");
    } else if (is<Field>(row)) {
        const fields = beginFields(out, row.structure ?? "");
        member(out, row.name, remaining === 0 && is<string>(leaf) ? leaf : null);
        nested(out, tree, path, remaining, leaf);
        endFields(out, fields);
    } else if (is<Common>(row)) {
        const alternatives = out.parts.begin(out.depth, null);
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            if (i !== 0) {
                out.parts.infix("|");
            }
            const field = tree.projections.at(tree.projections.item(row.fields, i));
            openVariant(out, field.tag);
            const fields = beginFields(out, field.structure ?? "");
            member(out, field.name, remaining === 0 && is<string>(leaf) ? leaf : null);
            nested(out, tree, path, remaining, leaf);
            endFields(out, fields);
            closeVariant(out, field.tag);
        }
        out.parts.end(alternatives, "", null);
    } else {
        throw new Error("Expected a field or arm in Rust pattern");
    }
}

function beginFields(out: mut<Writer>, structure: string): uint32 {
    out.path(structure);
    out.text(" {");
    return out.parts.begin(out.depth, " ");
}

function endFields(out: mut<Writer>, fields: uint32): void {
    out.parts.separator();
    out.text("..");
    out.parts.end(fields, " ", "");
    out.text("}");
}

function member(out: mut<Writer>, name: string, inner: string | null): void {
    if (inner !== null && (inner === name || inner === concat("ref ", name) || inner === concat("ref mut ", name))) {
        return;
    }
    out.text(name);
    out.text(": ");
}

// One pattern for all parts. Their paths agree up to this level, and no part contains another.
function partsPattern(out: mut<Writer>, tree: Tree, parts: IdList<HeldPart>, place: boolean, level: uint32): void {
    const first = tree.heldParts.at(parts.at(0));
    if (depth(tree, first.place) === level) {
        return out.text(concat(place ? (first.write ? "ref mut " : "ref ") : "", binding(tree, first.name)));
    }
    const fields = beginFields(out, fieldAt(tree, first.place, level).structure ?? "");
    for (let i: uint32 = 0; i < parts.count(); i += 1) {
        const field = tree.heldParts.at(parts.at(i));
        const name = fieldAt(tree, field.place, level).name;
        let same = new IdList<HeldPart>();
        let seen = false;
        for (let j: uint32 = 0; j < parts.count(); j += 1) {
            if (fieldAt(tree, tree.heldParts.at(parts.at(j)).place, level).name === name) {
                seen = seen || j < i;
                same.append(parts.at(j));
            }
        }
        if (!seen) {
            if (i !== 0) {
                out.parts.separator();
            }
            if (depth(tree, field.place) === level + 1) {
                const inner = concat(place ? (field.write ? "ref mut " : "ref ") : "", binding(tree, field.name));
                member(out, name, inner);
                out.text(inner);
            } else {
                member(out, name, null);
                partsPattern(out, tree, same, place, level + 1);
            }
        }
    }
    endFields(out, fields);
}

// The value of a storage slot which is filled here. The slot itself is not lent.
export function presentSlot(out: mut<Writer>, name: string, write: boolean): void {
    out.text(concat("(*match ", name));
    out.text(write ? " { Some(ref mut value) => value" : " { Some(ref value) => value");
    out.text(", None => unreachable!() })");
}

// A field of a value that some ways have assembled and others not. A caller that writes the parentheses itself starts here.
export function assembledPart(out: mut<Writer>, tree: Tree, row: Part): void {
    if (row.taken) {
        out.text(binding(tree, row.local));
        return out.text(".take().unwrap()");
    }
    out.text("*(match ");
    out.text(binding(tree, row.owner));
    const form = row.write ? "ref mut " : "ref ";
    const structure = row.structure;
    if (structure === null) {
        out.text(concat(" { Some(", concat(form, "whole) => &")));
        out.text(row.write ? "mut whole." : "whole.");
        out.text(row.name);
    } else {
        out.text(" { Some(");
        const fields = beginFields(out, structure);
        const inner = concat(form, "part");
        member(out, row.name, inner);
        out.text(inner);
        endFields(out, fields);
        out.text(") => part");
    }
    out.text(", None => &");
    out.text(row.write ? "mut " : "");
    presentSlot(out, binding(tree, row.local), row.write);
    out.text(" })");
}
