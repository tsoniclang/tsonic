import { optionalPayload } from "@program/types/type-contents";
import { readPath } from "../../layout/view.js";
import { Forms } from "../types/typing.js";
import type { Id } from "@base/identity/id";
import type { TypeId } from "@types/rows/type-rows";
import { IdList } from "@base/identity/list";
import { kindUnion, kindInterface } from "@types/domains/domains";
import type { Verified } from "@core/bodies/verified";
import type { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { readPassing } from "@types/rows/type-rows";
import { pointer } from "../../layout/loan.js";
import type { Program } from "@program/rows/program";
import { pack } from "./arm.js";
import { absence, armPath, loanArm, nullable, tagged } from "../../layout/union.js";
import { VerifiedAccess, Adapt, Lent, Mapping, Builtin, type Expression, Remap, Matches, Method, Optional, VariantPath } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";
import { Access, place } from "./place.js";

export function widen(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Widen): Assign | null {
    const mode = code.body.slot(row.result).content;
    if (!program.types.kind(row.to).same(kindUnion) || mode.mutable()) return null;
    const result = frame.name(row.result);
    if (absence(program, row.from)) return new Assign(result, tree.expressions.add(new Optional(null)));
    const value = taken(tree, frame, program, row.value);
    if (value === null) return null;
    if (mode.read()) return widened(tree, frame, program, row, value);
    if (row.from.same(row.to)) return new Assign(result, value);
    if (program.types.kind(row.from).same(kindUnion)) return new Assign(result, remap(tree, program, row, value, false));
    const arm = optionalPayload(program, row.to);
    if (arm !== null && !row.from.same(arm)) return null;
    return new Assign(result, pack(tree, new Forms(program, frame.layout), row.to, row.from, value));
}

export function widened(tree: mut<Tree>, frame: Frame, program: Program, row: Widen, value: Id<Expression>): Assign | null {
    const result = frame.name(row.result);
    if (absence(program, row.from)) return new Assign(result, tree.expressions.add(new Optional(null)));
    const arm = optionalPayload(program, row.to);
    if (row.from.same(row.to)) return new Assign(result, value);
    if (program.types.kind(row.from).same(kindUnion)) return new Assign(result, remap(tree, program, row, value, true));
    if (arm !== null && !row.from.same(arm)) return null;
    let loan = value;
    if (pointer(program, row.from, readPassing, frame.layout)) {
        if (tree.isReference(value)) loan = invoke(tree, "core::ptr::NonNull::from", value);
        else {
            const raw = tree.expressions.add(new Method(value, "cast_mut"));
            const address = invoke(tree, "core::ptr::NonNull::new_unchecked", raw);
            loan = tree.expressions.add(new VerifiedAccess(address));
        }
    }
    if (arm === null) loan = invoke(tree, loanArm(row.to, row.from), loan);
    if (nullable(program, row.to)) loan = tree.expressions.add(new Optional(loan));
    return new Assign(result, loan);
}

export function test(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Test): Assign | null {
    if (row.shape !== null) return null;
    const type = code.body.place(row.place).type;
    const value = place(tree, frame, program, code, new Access(row.place, false, false));
    if (value === null) return null;
    const result = frame.name(row.result);
    if (row.arms.count === 0 || row.arms.count === program.types.memberCount(type)) {
        return new Assign(result, tree.expressions.add(new Matches(value, row.arms.count !== 0)));
    }
    if (tagged(program, type)) {
        const option = nullable(program, type);
        let tags = new IdList<VariantPath>();
        for (let i: uint32 = 0; i < row.arms.count; i += 1) {
            const member = code.body.at(row.arms, i);
            const path = absence(program, member) ? "" : is<Lent>(tree.expressions.at(value)) ? loanArm(type, member) : armPath(type, member);
            tags.append(tree.tags.add(new VariantPath(path, option)));
        }
        const run = tree.tags.run(tags);
        return new Assign(result, tree.expressions.add(new Matches(value, run)));
    }
    const member = code.body.at(row.arms, 0);
    const method = absence(program, member) ? "is_none" : "is_some";
    return new Assign(result, tree.expressions.add(new Method(value, method)));
}

function tag(program: Program, union: TypeId, arm: TypeId, loan: boolean): VariantPath {
    if (absence(program, arm)) return new VariantPath("", false);
    if (optionalPayload(program, union) !== null) return new VariantPath("Some", false);
    return new VariantPath(loan ? loanArm(union, arm) : armPath(union, arm), nullable(program, union));
}

// The storage type can have more arms than the value that reaches
// this operation. Only name variants which exist in the destination.
function contains(program: Program, type: TypeId, member: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (program.types.member(type, i).same(member)) return true;
    }
    return false;
}

function invoke(tree: mut<Tree>, path: string, value: Id<Expression>): Id<Expression> {
    let values = new IdList<Expression>();
    values.append(value);
    const run = tree.expressions.run(values);
    return tree.expressions.add(new Builtin(path, run, false));
}

function remap(tree: mut<Tree>, program: Program, row: Widen, value: Id<Expression>, loan: boolean): Id<Expression> {
    let pairs = new IdList<Mapping>();
    let partial = false;
    for (let i: uint32 = 0; i < program.types.memberCount(row.from); i += 1) {
        const member = program.types.member(row.from, i);
        if (!contains(program, row.to, member)) {
            partial = true;
            continue;
        }
        const from = tag(program, row.from, member, loan);
        const to = tag(program, row.to, member, loan);
        pairs.append(tree.mappings.add(new Mapping(from, to, "same")));
    }
    const run = tree.mappings.run(pairs);
    return tree.expressions.add(new Remap(value, run, false, partial));
}

export function lendUnion(tree: mut<Tree>, frame: Frame, program: Program, type: TypeId, value: Id<Expression>): Id<Expression> {
    if (is<Lent>(tree.expressions.at(value))) return value;
    let pairs = new IdList<Mapping>();
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const member = program.types.member(type, i);
        let action = "scalar";
        if (frame.layout.sliced(member)) action = readPath(member);
        else if (program.types.kind(member).same(kindInterface)) action = "object";
        else if (frame.layout.boxes.has(member)) action = "block";
        else if (pointer(program, member, readPassing, frame.layout)) action = "address";
        const from = tag(program, type, member, false);
        const to = tag(program, type, member, true);
        pairs.append(tree.mappings.add(new Mapping(from, to, action)));
    }
    const run = tree.mappings.run(pairs);
    return tree.expressions.add(new Remap(value, run, true, false));
}

// A verified copy can exclude owners which have no Clone implementation.
export function copyUnion(tree: mut<Tree>, frame: Frame, program: Program, type: TypeId, value: Id<Expression>): Id<Expression> {
    const loan = is<Lent>(tree.expressions.at(value));
    let pairs = new IdList<Mapping>();
    let partial = false;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const member = program.types.member(type, i);
        if (!absence(program, member) && !program.copies(member)) {
            partial = true;
            continue;
        }
        let action = "clone";
        if (loan) {
            action = pointer(program, member, readPassing, frame.layout) ? "read" : "same";
            if (frame.layout.boxes.has(member)) action = "rebox";
        }
        const from = tag(program, type, member, loan);
        const to = tag(program, type, member, false);
        pairs.append(tree.mappings.add(new Mapping(from, to, action)));
    }
    const run = tree.mappings.run(pairs);
    return tree.expressions.add(new Remap(value, run, !loan, partial));
}

// Rust returns Option<Element>. The language adds absence to the
// element's union once, which can change the enum that owns each arm.
export function lift(tree: mut<Tree>, forms: Forms, element: TypeId, output: TypeId, value: Id<Expression>): Id<Expression> {
    const program: borrow<Program> = forms.program;
    if (!program.types.kind(element).same(kindUnion)) {
        if (!forms.layout.boxes.has(element)) return value;
        return tree.expressions.add(new Adapt(value, "option-block"));
    }
    if (nullable(program, element)) return tree.expressions.add(new Method(value, "flatten"));
    let pairs = new IdList<Mapping>();
    const none = new VariantPath("", false);
    pairs.append(tree.mappings.add(new Mapping(none, none, "same")));
    for (let i: uint32 = 0; i < program.types.memberCount(element); i += 1) {
        const member = program.types.member(element, i);
        const source = new VariantPath(armPath(element, member), true);
        const target = tag(program, output, member, false);
        pairs.append(tree.mappings.add(new Mapping(source, target, "same")));
    }
    const run = tree.mappings.run(pairs);
    return tree.expressions.add(new Remap(value, run, false, false));
}
