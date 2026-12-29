import { arrowPath, supplierTag } from "../../selection/names.js";
import { concat } from "../../platform/format.js";
import { optionalPayload } from "@program/types/type-contents";
import { readPath } from "../../layout/view.js";
import { Forms } from "../types/typing.js";
import { Id } from "@base/identity/id";

import { type TypeId, readPassing } from "@types/rows/type-rows";
import { IdList } from "@base/identity/list";
import { kindInt32, kindString, kindCallable, kindUnion, kindInterface } from "@types/domains/domains";
import type { Conversion, Verified } from "@core/bodies/verified";
import type { Run } from "../../tree/run.js";
import type { OperationId } from "@core/operations/operation";
import { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import { is, type borrow, type mut, type uint32 } from "@platform/core";

import { pointer } from "../../layout/loan.js";
import type { Program } from "@program/rows/program";
import { armPath, pack } from "./arm.js";
import { absence, nullable, tagged } from "../../layout/union.js";
import {
    VerifiedAccess,
    Adapt,
    Extract,
    Lent,
    Mapping,
    Builtin,
    type Expression,
    Remap,
    Matches,
    Method,
    Optional,
    VariantPath,
} from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { jobAt } from "../operations/job.js";
import { taken } from "../slots/operand.js";
import { Access, place } from "./place.js";

export function widen(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Assign | null {
    const forms = new Forms(program, frame.layout);
    const row = code.body.row(id).operation;
    if (!is<Widen>(row)) {
        return null;
    }
    const change = code.conversion(id);
    const result = frame.name(row.result);
    if (change.absent && !change.from.same(change.to) && !program.types.kind(change.from).same(kindUnion)) {
        return new Assign(result, tree.expressions.add(new Optional(null)));
    }
    const value = jobAt(tree, frame, program, id, 0) ?? taken(tree, frame, program, row.value);
    if (value === null) {
        return null;
    }
    if (change.from.same(change.to) || frame.layout.environments.job(frame.uses.body, row.result.position)) {
        return new Assign(result, value);
    }
    if (program.types.kind(change.from).same(kindInterface) && program.types.kind(change.to).same(kindInterface)) {
        return new Assign(result, value);
    }
    if (program.types.kind(change.from).same(kindCallable) && program.types.kind(change.to).same(kindCallable)) {
        const next = frame.layout.arrow(program, change.to);
        if (next.pointer) {
            return new Assign(result, value);
        }
        const path = concat(arrowPath(change.to), concat("::", supplierTag(change.from)));
        return new Assign(result, invoke(tree, path, value));
    }
    const read = change.access.read() || frame.uses.original(row.result.position);
    if (program.types.kind(change.from).same(kindUnion)) {
        const payload = change.payload;
        if (payload !== null && payload.same(change.to)) {
            const source = tag(tree, forms, change.from, payload, read);
            const item = tree.expressions.add(
                new Extract(value, source, false, true, !read && frame.layout.boxes.has(payload)),
            );
            if (!read || !pointer(program, payload, readPassing, frame.layout)) {
                return new Assign(result, item);
            }
            const address = tree.expressions.add(new Method(item, "as_ptr"));
            return new Assign(result, tree.expressions.add(new Method(address, "cast_const")));
        }
        const mapping = remap(tree, forms, code, change, read);
        return new Assign(
            result,
            tree.expressions.add(
                new Remap(value, mapping, false, change.possible.count < program.types.memberCount(change.from)),
            ),
        );
    }
    const arm = change.payload;
    if (arm === null) {
        return null;
    }
    if (!read) {
        return new Assign(result, pack(tree, forms, change.to, arm, value));
    }
    let loan = value;
    if (pointer(program, arm, readPassing, frame.layout)) {
        if (tree.isReference(value)) {
            loan = invoke(tree, "core::ptr::NonNull::from", value);
        } else {
            const raw = tree.expressions.add(new Method(value, "cast_mut"));
            const address = invoke(tree, "core::ptr::NonNull::new_unchecked", raw);
            loan = tree.expressions.add(new VerifiedAccess(address));
        }
    }
    if (tagged(program, change.to)) {
        const path = armPath(tree, forms, change.to, arm, true);
        loan = invoke(tree, path, loan);
    }
    if (nullable(program, change.to)) {
        loan = tree.expressions.add(new Optional(loan));
    }
    return new Assign(result, loan);
}

export function test(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Test): Assign | null {
    const forms = new Forms(program, frame.layout);
    if (row.shape !== null) {
        return null;
    }
    const type = code.body.place(row.place).type;
    const value = place(tree, frame, program, code, new Access(row.place, false, false));
    if (value === null) {
        return null;
    }
    const result = frame.name(row.result);
    if (row.arms.count === 0 || row.arms.count === program.types.memberCount(type)) {
        return new Assign(result, tree.expressions.add(new Matches(value, row.arms.count !== 0)));
    }
    if (tagged(program, type)) {
        const option = nullable(program, type);
        const loan = is<Lent>(tree.expressions.at(value));
        let tags = new IdList<VariantPath>();
        for (let i: uint32 = 0; i < row.arms.count; i += 1) {
            const member = code.body.at(row.arms, i);
            const path = absence(program, member) ? "" : armPath(tree, forms, type, member, loan);
            tags.append(tree.tags.add(new VariantPath(path, option)));
        }
        const run = tree.tags.run(tags);
        return new Assign(result, tree.expressions.add(new Matches(value, run)));
    }
    const member = code.body.at(row.arms, 0);
    const method = absence(program, member) ? "is_none" : "is_some";
    return new Assign(result, tree.expressions.add(new Method(value, method)));
}

export function tag(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, loan: boolean): VariantPath {
    const program: borrow<Program> = forms.program;
    if (absence(program, arm)) {
        return new VariantPath("", false);
    }
    if (optionalPayload(program, union) !== null) {
        return new VariantPath("Some", false);
    }
    return new VariantPath(armPath(tree, forms, union, arm, loan), nullable(program, union));
}

function invoke(tree: mut<Tree>, path: string, value: Id<Expression>): Id<Expression> {
    let values = new IdList<Expression>();
    values.append(value);
    const run = tree.expressions.run(values);
    return tree.expressions.add(new Builtin(path, run, false));
}

// Only the published alternatives can reach this conversion.
function remap(tree: mut<Tree>, forms: Forms, code: Verified, change: Conversion, loan: boolean): Run<Mapping> {
    let pairs = new IdList<Mapping>();
    for (let i: uint32 = 0; i < change.possible.count; i += 1) {
        const member = code.at(change.possible, i);
        const from = tag(tree, forms, change.from, member, loan);
        const to = tag(tree, forms, change.to, member, loan);
        pairs.append(tree.mappings.add(new Mapping(from, to, "same")));
    }
    return tree.mappings.run(pairs);
}

export function lendUnion(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    type: TypeId,
    value: Id<Expression>,
): Id<Expression> {
    const forms = new Forms(program, frame.layout);
    if (is<Lent>(tree.expressions.at(value))) {
        return value;
    }
    let pairs = new IdList<Mapping>();
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const member = program.types.member(type, i);
        let action = "scalar";
        if (frame.layout.sliced(member)) {
            action = readPath(member);
        } else if (program.types.kind(member).same(kindInterface)) {
            action = "object";
        } else if (frame.layout.boxes.has(member)) {
            action = "block";
        } else if (pointer(program, member, readPassing, frame.layout)) {
            action = "address";
        }
        const from = tag(tree, forms, type, member, false);
        const to = tag(tree, forms, type, member, true);
        pairs.append(tree.mappings.add(new Mapping(from, to, action)));
    }
    const run = tree.mappings.run(pairs);
    return tree.expressions.add(new Remap(value, run, true, false));
}

// A verified copy can exclude owners which have no Clone implementation.
export function copyUnion(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    type: TypeId,
    value: Id<Expression>,
): Id<Expression> {
    const forms = new Forms(program, frame.layout);
    const loan = is<Lent>(tree.expressions.at(value));
    let pairs = new IdList<Mapping>();
    let partial = false;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const member = program.types.member(type, i);
        if (!absence(program, member) && !program.implicit(member)) {
            partial = true;
            continue;
        }
        let action = "clone";
        if (loan) {
            action = pointer(program, member, readPassing, frame.layout) ? "read" : "same";
            if (frame.layout.boxes.has(member)) {
                action = "rebox";
            }
        }
        const from = tag(tree, forms, type, member, loan);
        const to = tag(tree, forms, type, member, false);
        pairs.append(tree.mappings.add(new Mapping(from, to, action)));
    }
    const run = tree.mappings.run(pairs);
    return tree.expressions.add(new Remap(value, run, !loan, partial));
}

// Rust returns Option<Element>. The language adds absence to the
// element's union once, which can change the enum that owns each arm.
export function lift(
    tree: mut<Tree>,
    forms: Forms,
    element: TypeId,
    output: TypeId,
    value: Id<Expression>,
): Id<Expression> {
    const program: borrow<Program> = forms.program;
    if (!program.types.kind(element).same(kindUnion)) {
        if (!forms.layout.boxes.has(element)) {
            return value;
        }
        return tree.expressions.add(new Adapt(value, "option-block"));
    }
    if (nullable(program, element)) {
        return tree.expressions.add(new Method(value, "flatten"));
    }
    let pairs = new IdList<Mapping>();
    const none = new VariantPath("", false);
    pairs.append(tree.mappings.add(new Mapping(none, none, "same")));
    for (let i: uint32 = 0; i < program.types.memberCount(element); i += 1) {
        const member = program.types.member(element, i);
        const source = new VariantPath(armPath(tree, forms, element, member, false), true);
        const target = tag(tree, forms, output, member, false);
        pairs.append(tree.mappings.add(new Mapping(source, target, "same")));
    }
    const run = tree.mappings.run(pairs);
    return tree.expressions.add(new Remap(value, run, false, false));
}

// Map the three checked code alternatives by kind, independently of their source order.
export function nativeCode(tree: mut<Tree>, forms: Forms, code: TypeId, value: Id<Expression>): Id<Expression> {
    let arms = new IdList<Mapping>();
    for (let i: uint32 = 0; i < forms.program.types.memberCount(code); i += 1) {
        const arm = forms.program.types.member(code, i);
        const kind = forms.program.types.kind(arm);
        const text = kind.same(kindString);
        const name = text ? "Name" : kind.same(kindInt32) ? "Number" : "Absent";
        const path = new VariantPath(concat("tsonic_runtime::fault::NativeCode::", name), false);
        const source = tag(tree, forms, code, arm, true);
        arms.append(tree.mappings.add(new Mapping(source, path, text ? "read" : "same")));
    }
    return tree.expressions.add(new Remap(value, tree.mappings.run(arms), false, false));
}
