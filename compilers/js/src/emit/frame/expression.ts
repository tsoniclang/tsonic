import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import {
    ArrayBuild,
    Binary,
    Create,
    type Expression,
    type FieldValue,
    Invoke,
    Member,
    ObjectBuild,
    Reference,
    Unary,
} from "../../tree/expression.js";
import type { Intrinsic } from "../../tree/intrinsic.js";
import { IntegerLiteral, keywordNull, TextLiteral } from "../../tree/literal.js";
import {
    type BinaryOperator,
    type UnaryOperator,
    operatorEqual,
    operatorNotEqual,
    operatorNot,
} from "../../tree/operator.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

export type ExpressionId = Id<Expression>;

export function reference(tree: mut<Tree>, binding: Id<Binding>): ExpressionId {
    return tree.addExpression(new Reference(binding));
}
export function integer(tree: mut<Tree>, value: uint32): ExpressionId {
    return tree.addExpression(new IntegerLiteral(false, value));
}
export function text(tree: mut<Tree>, value: string): ExpressionId {
    return tree.addExpression(new TextLiteral(value));
}
export function member(tree: mut<Tree>, object: ExpressionId, name: string): ExpressionId {
    return tree.addExpression(new Member(object, name));
}

export function nothing(tree: mut<Tree>): ExpressionId {
    return tree.addExpression(keywordNull);
}

export function list(tree: mut<Tree>, items: IdList<Expression>): ExpressionId {
    const run = tree.expressions.run(items);
    return tree.addExpression(new ArrayBuild(run));
}

export function object(tree: mut<Tree>, fields: IdList<FieldValue>): ExpressionId {
    const run = tree.fields.run(fields);
    return tree.addExpression(new ObjectBuild(run));
}

export function create(tree: mut<Tree>, callee: ExpressionId, inputs: IdList<Expression>): ExpressionId {
    const run = tree.expressions.run(inputs);
    return tree.addExpression(new Create(callee, run));
}

export function create1(tree: mut<Tree>, callee: Intrinsic, input: ExpressionId): ExpressionId {
    const target = tree.addExpression(callee);
    let inputs = new IdList<Expression>();
    inputs.append(input);
    return create(tree, target, inputs);
}

export function binary(
    tree: mut<Tree>,
    operator: BinaryOperator,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    return tree.addExpression(new Binary(operator, left, right));
}

export function unary(tree: mut<Tree>, operator: UnaryOperator, operand: ExpressionId): ExpressionId {
    if (operator.same(operatorNot)) {
        const compare = tree.binary(operand);
        if (compare !== null && (compare.operator.same(operatorEqual) || compare.operator.same(operatorNotEqual))) {
            const opposite = compare.operator.same(operatorEqual) ? operatorNotEqual : operatorEqual;
            return binary(tree, opposite, compare.left, compare.right);
        }
    }
    return tree.addExpression(new Unary(operator, operand));
}

export function invoke(tree: mut<Tree>, callee: ExpressionId, inputs: IdList<Expression>): ExpressionId {
    const run = tree.expressions.run(inputs);
    return tree.addExpression(new Invoke(callee, run));
}

export function invokeMember(
    tree: mut<Tree>,
    object: ExpressionId,
    name: string,
    inputs: IdList<Expression>,
): ExpressionId {
    const callee = member(tree, object, name);
    return invoke(tree, callee, inputs);
}

export function invoke1(tree: mut<Tree>, callee: ExpressionId, input: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(input);
    return invoke(tree, callee, inputs);
}

export function intrinsic1(tree: mut<Tree>, callee: Intrinsic, input: ExpressionId): ExpressionId {
    const target = tree.addExpression(callee);
    return invoke1(tree, target, input);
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

export function intrinsic2(
    tree: mut<Tree>,
    callee: Intrinsic,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    const target = tree.addExpression(callee);
    return invoke2(tree, target, first, second);
}

// The block of a function that only gives a value.
export function returning(tree: mut<Tree>, value: ExpressionId): Block {
    let statements = new IdList<Statement>();
    statements.append(tree.addStatement(new Return(value)));
    return tree.block(statements);
}
