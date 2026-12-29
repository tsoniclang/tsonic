import { design } from "../../../design.js";
import type { Conversion, Verified } from "@core/bodies/verified";
import type { TypeId } from "@types/rows/type-rows";
import { type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";

export function present(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    design();
}

export function active(tree: mut<Tree>, layout: Layout, union: TypeId, value: ExpressionId, arm: TypeId): ExpressionId {
    design();
}

export function testsTwice(layout: Layout, union: TypeId, arm: TypeId): boolean {
    design();
}

export function widensByArm(layout: Layout, conversion: Conversion): boolean {
    design();
}

export function untagged(tree: mut<Tree>, value: ExpressionId, nullable: boolean): ExpressionId {
    design();
}

export function inUnion(
    tree: mut<Tree>,
    layout: Layout,
    union: TypeId,
    arm: TypeId,
    value: ExpressionId,
): ExpressionId {
    design();
}

export function widen(
    tree: mut<Tree>,
    code: Verified,
    layout: Layout,
    conversion: Conversion,
    value: ExpressionId,
): ExpressionId {
    design();
}
