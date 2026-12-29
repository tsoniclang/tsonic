import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { is, type mut, type uint32 } from "@platform/core";
import type { Binding } from "../../tree/binding.js";
import {
    Binary,
    type Expression,
    Invoke,
    ListLiteral,
    Load,
    Member,
    Named,
    Reference,
    Take,
    TypeValue,
    Unary,
} from "../../tree/expression.js";
import { IntegerLiteral, TextLiteral, TruthLiteral } from "../../tree/literal.js";
import type { BinaryOperator, UnaryOperator } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";

export type ExpressionId = Id<Expression>;

// Only the emitter can write this name. The operation that uses it can take its owner.
export function temporaryName(tree: Tree, value: ExpressionId): boolean {
    const row = tree.expressions.at(value);
    return is<Reference>(row) && tree.bindings.at(row.binding).wanted === null;
}

export function reference(tree: mut<Tree>, binding: Id<Binding>): ExpressionId {
    return tree.expressions.add(new Reference(binding));
}
export function text(tree: mut<Tree>, value: string): ExpressionId {
    return tree.expressions.add(new TextLiteral(value));
}
export function truth(tree: mut<Tree>, value: boolean): ExpressionId {
    return tree.expressions.add(new TruthLiteral(value));
}

export function binary(
    tree: mut<Tree>,
    operator: BinaryOperator,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    return tree.expressions.add(new Binary(operator, left, right));
}

export function unary(tree: mut<Tree>, operator: UnaryOperator, operand: ExpressionId): ExpressionId {
    return tree.expressions.add(new Unary(operator, operand));
}

export function invoke(tree: mut<Tree>, callee: ExpressionId, inputs: IdList<Expression>): ExpressionId {
    const run = tree.expressions.run(inputs);
    return tree.expressions.add(new Invoke(callee, run, false));
}

export function invoke1(tree: mut<Tree>, callee: ExpressionId, input: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(input);
    return invoke(tree, callee, inputs);
}

export function invoke2(
    tree: mut<Tree>,
    callee: ExpressionId,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(first);
    inputs.append(second);
    return invoke(tree, callee, inputs);
}

export function invoke0(tree: mut<Tree>, callee: ExpressionId): ExpressionId {
    const inputs = new IdList<Expression>();
    return invoke(tree, callee, inputs);
}

export function invoke3(
    tree: mut<Tree>,
    callee: ExpressionId,
    first: ExpressionId,
    second: ExpressionId,
    third: ExpressionId,
): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(first);
    inputs.append(second);
    inputs.append(third);
    return invoke(tree, callee, inputs);
}

export function integer(tree: mut<Tree>, value: uint32): ExpressionId {
    return tree.expressions.add(new IntegerLiteral(0, value, false));
}
export function member(tree: mut<Tree>, value: ExpressionId, name: string): ExpressionId {
    return tree.expressions.add(new Member(value, name, null));
}
export function load(tree: mut<Tree>, pointer: ExpressionId, change: boolean | null): ExpressionId {
    return tree.expressions.add(new Load(pointer, change));
}
export function take(tree: mut<Tree>, place: ExpressionId): ExpressionId {
    return tree.expressions.add(new Take(place));
}
export function named(tree: mut<Tree>, name: string, value: ExpressionId): ExpressionId {
    return tree.expressions.add(new Named(name, value));
}
export function typeValue(tree: mut<Tree>, type: Id<Type>): ExpressionId {
    return tree.expressions.add(new TypeValue(type));
}

// `value.name()`
export function method0(tree: mut<Tree>, value: ExpressionId, name: string): ExpressionId {
    const callee = member(tree, value, name);
    return invoke0(tree, callee);
}

export function method1(tree: mut<Tree>, value: ExpressionId, name: string, input: ExpressionId): ExpressionId {
    const callee = member(tree, value, name);
    return invoke1(tree, callee, input);
}

// [a, b]
export function list(tree: mut<Tree>, items: IdList<Expression>): ExpressionId {
    const run = tree.expressions.run(items);
    return tree.expressions.add(new ListLiteral(run));
}

export function method2(
    tree: mut<Tree>,
    value: ExpressionId,
    name: string,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    const callee = member(tree, value, name);
    return invoke2(tree, callee, first, second);
}
