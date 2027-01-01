import { PlaceType } from "../../tree/type.js";
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32, is } from "@platform/core";
import type { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import type { BinaryOperator, UnaryOperator } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";

export type ExpressionId = Id<Expression>;

export function temporaryName(tree: Tree, value: ExpressionId): boolean {
    design();
}

export function reference(tree: mut<Tree>, binding: Id<Binding>): ExpressionId {
    design();
}

export function text(tree: mut<Tree>, value: string): ExpressionId {
    design();
}

export function truth(tree: mut<Tree>, value: boolean): ExpressionId {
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

/** [lld] The opposite of a condition. A second `not` is removed, and `is` and `is not` change into each other. */
export function negated(tree: mut<Tree>, operand: ExpressionId): ExpressionId {
    design();
}

export function unary(tree: mut<Tree>, operator: UnaryOperator, operand: ExpressionId): ExpressionId {
    design();
}

export function invoke(tree: mut<Tree>, callee: ExpressionId, inputs: IdList<Expression>): ExpressionId {
    design();
}

export function invoke1(tree: mut<Tree>, callee: ExpressionId, input: ExpressionId): ExpressionId {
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

export function invoke0(tree: mut<Tree>, callee: ExpressionId): ExpressionId {
    design();
}

export function invoke3(
    tree: mut<Tree>,
    callee: ExpressionId,
    first: ExpressionId,
    second: ExpressionId,
    third: ExpressionId,
): ExpressionId {
    design();
}

export function integer(tree: mut<Tree>, value: uint32): ExpressionId {
    design();
}

export function member(tree: mut<Tree>, value: ExpressionId, name: string): ExpressionId {
    design();
}

export function load(tree: mut<Tree>, pointer: ExpressionId, change: boolean | null): ExpressionId {
    design();
}

export function take(tree: mut<Tree>, place: ExpressionId): ExpressionId {
    design();
}

export function named(tree: mut<Tree>, name: string, value: ExpressionId): ExpressionId {
    design();
}

export function typeValue(tree: mut<Tree>, type: Id<Type>): ExpressionId {
    design();
}

export function method0(tree: mut<Tree>, value: ExpressionId, name: string): ExpressionId {
    design();
}

/** [lld] Invoke a parameterless accessor whose result is a place. */
export function callPlace(tree: mut<Tree>, callee: ExpressionId): ExpressionId {
    design();
}

/** [lld] A call of a runtime method that shows a place inside value: the content of a Keep, a box or an optional. The Invoke says that it returns a place. The name of a method never says it, because an author can use the same name for a method that makes a new value. */
export function shown(tree: mut<Tree>, value: ExpressionId, name: string): ExpressionId {
    design();
}

export function method1(tree: mut<Tree>, value: ExpressionId, name: string, input: ExpressionId): ExpressionId {
    design();
}

export function list(tree: mut<Tree>, items: IdList<Expression>): ExpressionId {
    design();
}

export function method2(
    tree: mut<Tree>,
    value: ExpressionId,
    name: string,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] The type of an already evaluated local or projected field, before any consuming move. */
export function placeType(tree: Tree, value: ExpressionId): PlaceType | null {
    design();
}
