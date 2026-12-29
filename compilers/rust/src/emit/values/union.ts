import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { optionalPayload } from "@program/types/type-contents";
import { arrowPath, supplierTag } from "../../selection/names.js";
import { Builtin } from "../../tree/expression.js";
import { kindCallable, kindInt32, kindString, kindUnion } from "@types/domains/domains";
import { type TypeId } from "@types/rows/type-rows";
import { type Cast, type TypeTest } from "@core/bodies/expressions";
import { type Use } from "@program/targets/control/events";
import { type Tree } from "../../tree/tree.js";
import { type Expression, Mapping, Optional, Matches, Remap, VariantPath } from "../../tree/expression.js";
import { concat } from "../../platform/format.js";
import { absence, nullable } from "../../layout/union.js";
import { type Frame, type ExpressionId } from "../frame/frame.js";
import { Forms } from "../types/typing.js";
import { ArmSource, armPath, pack, selectArm } from "./arm.js";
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

export function test(frame: mut<Frame>, page: Source, row: TypeTest<Use>, value: ExpressionId): ExpressionId {
    const type = page.body.expression(row.value.expression).type;
    const forms = new Forms(page.program, page.layout);
    let tags = new IdList<VariantPath>();
    for (let i: uint32 = 0; i < rowCount(row.types); i += 1) {
        const arm = tag(frame.tree, forms, type, rowAt(row.types, i), row.value.mode.read());
        tags.append(frame.tree.tags.add(arm));
    }
    const pattern = new Matches(value, frame.tree.tags.run(tags));
    return frame.expression(pattern);
}
export function widen(
    frame: mut<Frame>,
    page: Source,
    row: Cast<Use>,
    value: ExpressionId,
    target: TypeId,
): ExpressionId | null {
    const type = page.body.expression(row.value.expression).type;
    if (type.same(target)) {
        return value;
    }
    const forms = new Forms(page.program, page.layout);
    if (page.program.types.kind(target).same(kindCallable) && page.program.types.kind(type).same(kindCallable)) {
        const path = arrowPath(target);
        frame.tree.usage.name(path);
        let inputs = new IdList<Expression>();
        inputs.append(value);
        const variant = concat(path, concat("::", supplierTag(type)));
        const args = frame.tree.expressions.run(inputs);
        return frame.expression(new Builtin(variant, args, false));
    }
    if (page.program.types.kind(target).same(kindUnion)) {
        if (absence(page.program, type)) {
            return frame.expression(new Optional(null));
        }
        if (!page.program.types.kind(type).same(kindUnion)) {
            return pack(frame.tree, forms, target, type, value);
        }
        let maps = new IdList<Mapping>();
        for (let i: uint32 = 0; i < page.program.types.memberCount(type); i += 1) {
            const arm = page.program.types.member(type, i);
            const from = tag(frame.tree, forms, type, arm, row.value.mode.read());
            const to = tag(frame.tree, forms, target, arm, row.value.mode.read());
            maps.append(frame.tree.mappings.add(new Mapping(from, to, "same")));
        }
        const mapping = new Remap(value, frame.tree.mappings.run(maps), row.value.mode.read(), false);
        return frame.expression(mapping);
    }
    if (page.program.types.kind(type).same(kindUnion)) {
        return selectArm(frame.tree, forms, new ArmSource(type, value, row.value.mode.read(), false), target);
    }
    return value;
}
