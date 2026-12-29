import { type Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { optionalPayload } from "@program/types/type-contents";
import { kindInt32, kindString, kindUnion } from "@types/domains/domains";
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

export function test(frame: mut<Frame>, row: TypeTest<Use>, value: ExpressionId): ExpressionId {
    const type = frame.body.expression(row.value.expression).type;
    const forms = new Forms(frame.link.program, frame.link.layout);
    let tags = new IdList<VariantPath>();
    for (let i: uint32 = 0; i < rowCount(row.types); i += 1) {
        const arm = tag(frame.link.tree, forms, type, rowAt(row.types, i), row.value.mode.read());
        tags.append(frame.link.tree.tags.add(arm));
    }
    return frame.expression(new Matches(value, frame.link.tree.tags.run(tags)));
}
export function widen(frame: mut<Frame>, row: Cast<Use>, value: ExpressionId, target: TypeId): ExpressionId | null {
    const type = frame.body.expression(row.value.expression).type;
    if (type.same(target)) return value;
    const forms = new Forms(frame.link.program, frame.link.layout);
    if (frame.link.program.types.kind(target).same(kindUnion)) {
        if (absence(frame.link.program, type)) return frame.expression(new Optional(null));
        if (!frame.link.program.types.kind(type).same(kindUnion))
            return pack(frame.link.tree, forms, target, type, value);
        let maps = new IdList<Mapping>();
        for (let i: uint32 = 0; i < frame.link.program.types.memberCount(type); i += 1) {
            const arm = frame.link.program.types.member(type, i);
            const from = tag(frame.link.tree, forms, type, arm, row.value.mode.read());
            const to = tag(frame.link.tree, forms, target, arm, row.value.mode.read());
            maps.append(frame.link.tree.mappings.add(new Mapping(from, to, "same")));
        }
        return frame.expression(new Remap(value, frame.link.tree.mappings.run(maps), row.value.mode.read(), false));
    }
    if (frame.link.program.types.kind(type).same(kindUnion))
        return selectArm(frame.link.tree, forms, new ArmSource(type, value, row.value.mode.read(), false), target);
    return value;
}
