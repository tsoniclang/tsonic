import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { type Expression, type FieldValue } from "../../tree/expression.js";
import type { Intrinsic } from "../../tree/intrinsic.js";
import type { BinaryOperator, UnaryOperator } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";

export type ExpressionId = Id<Expression>;

export function reference(tree: mut<Tree>, binding: Id<Binding>): ExpressionId {
    design();
}
export function integer(tree: mut<Tree>, value: uint32): ExpressionId {
    design();
}
export function text(tree: mut<Tree>, value: string): ExpressionId {
    design();
}
export function member(tree: mut<Tree>, object: ExpressionId, name: string): ExpressionId {
    design();
}

export function nothing(tree: mut<Tree>): ExpressionId {
    design();
}

export function list(tree: mut<Tree>, items: IdList<Expression>): ExpressionId {
    design();
}

export function object(tree: mut<Tree>, fields: IdList<FieldValue>): ExpressionId {
    design();
}

export function create(tree: mut<Tree>, callee: ExpressionId, inputs: IdList<Expression>): ExpressionId {
    design();
}

export function create1(tree: mut<Tree>, callee: Intrinsic, input: ExpressionId): ExpressionId {
    design();
}

export function binary(
    tree: mut<Tree>,
    operator: BinaryOperator,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Invert only strict equality and inequality. A relational test can include NaN. */
export function unary(tree: mut<Tree>, operator: UnaryOperator, operand: ExpressionId): ExpressionId {
    design();
}

export function invoke(tree: mut<Tree>, callee: ExpressionId, inputs: IdList<Expression>): ExpressionId {
    design();
}

export function invokeMember(
    tree: mut<Tree>,
    object: ExpressionId,
    name: string,
    inputs: IdList<Expression>,
): ExpressionId {
    design();
}

export function invoke1(tree: mut<Tree>, callee: ExpressionId, input: ExpressionId): ExpressionId {
    design();
}

export function intrinsic1(tree: mut<Tree>, callee: Intrinsic, input: ExpressionId): ExpressionId {
    design();
}

export function invoke2(
    tree: mut<Tree>,
    callee: ExpressionId,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    design();
}

export function intrinsic2(
    tree: mut<Tree>,
    callee: Intrinsic,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    design();
}

export function returning(tree: mut<Tree>, value: ExpressionId): Block {
    design();
}
