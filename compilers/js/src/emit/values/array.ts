import { IdList } from "@base/identity/list";
import { Error, is, type mut } from "@platform/core";
import {
    ArrayShape,
    formBoolean,
    formNull,
    formNumber,
    ListShape,
    NumberShape,
    PlainShape,
    type Shape,
    type Shapes,
    UnionShape,
    wide,
} from "../../layout/model/shape.js";
import { runtimeMakeBytes } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Arrow, Assign, Element, type Expression } from "../../tree/expression.js";
import { intrinsicArray, intrinsicFloat16Array, intrinsicUint8Array } from "../../tree/intrinsic.js";
import { TruthLiteral, WideLiteral } from "../../tree/literal.js";
import { Constant, Evaluate, Repeat, Return, type Statement, Variable } from "../../tree/statement.js";
import { operatorLess } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import {
    binary,
    create1,
    type ExpressionId,
    integer,
    invoke,
    invoke1,
    list,
    member,
    nothing,
    reference,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";

// An array or a list with these elements.
export function arrayOf(link: mut<Link>, shape: ArrayShape | ListShape, items: IdList<Expression>): ExpressionId {
    const values = list(link.tree, items);
    if (is<ArrayShape>(shape) && shape.half) {
        return create1(link.tree, intrinsicFloat16Array, values);
    }
    const bytes = is<ListShape>(shape) ? shape.packed : shape.packed;
    if (!bytes) {
        return values;
    }
    const data = create1(link.tree, intrinsicUint8Array, values);
    return is<ListShape>(shape) ? link.invoke1(runtimeMakeBytes, data) : data;
}

// A list whose elements will be written before their first read.
export function emptyList(link: mut<Link>, shape: ListShape, size: ExpressionId): ExpressionId {
    const array = create1(link.tree, shape.packed ? intrinsicUint8Array : intrinsicArray, size);
    return shape.packed ? link.invoke1(runtimeMakeBytes, array) : array;
}

// An array of this length whose elements are written later. One of bytes begins with zeros.
export function emptyArray(tree: mut<Tree>, shape: ArrayShape): ExpressionId {
    const length = integer(tree, shape.length);
    if (shape.half) {
        return create1(tree, intrinsicFloat16Array, length);
    }
    return create1(tree, shape.packed ? intrinsicUint8Array : intrinsicArray, length);
}

function zero(tree: mut<Tree>, element: Shape): ExpressionId {
    if (is<NumberShape>(element)) {
        return wide(element.domain) ? tree.addExpression(new WideLiteral(0, 0, false)) : integer(tree, 0);
    }
    if (is<UnionShape>(element) && element.nullable) {
        return nothing(tree);
    }
    if (is<PlainShape>(element) && element.form.same(formNumber)) {
        return integer(tree, 0);
    }
    if (is<PlainShape>(element) && element.form.same(formNull)) {
        return nothing(tree);
    }
    if (is<PlainShape>(element) && element.form.same(formBoolean)) {
        return tree.addExpression(new TruthLiteral(false));
    }
    throw new Error("The type has no zero value");
}

// Build rows in their own lexical scope, at the original expression site.
function rows(tree: mut<Tree>, shape: ArrayShape, array: ExpressionId, inner: ExpressionId): ExpressionId {
    const result = tree.bindings.add(new Binding("rows", 1));
    const index = tree.bindings.add(new Binding("i", 1));
    const value = reference(tree, result);
    const i = reference(tree, index);
    const length = integer(tree, shape.length);
    const condition = binary(tree, operatorLess, i, length);
    const target = tree.addExpression(new Element(value, i));
    const store = tree.addExpression(new Assign(target, inner));
    let body = new IdList<Statement>();
    body.append(tree.addStatement(new Evaluate(store)));
    const block = tree.block(body);
    let steps = new IdList<Statement>();
    steps.append(tree.addStatement(new Constant(result, array)));
    const first = new Variable(index, integer(tree, 0));
    steps.append(tree.addStatement(new Repeat(null, condition, null, block, first)));
    steps.append(tree.addStatement(new Return(value)));
    const parameters = tree.bindings.run(new IdList<Binding>());
    const routine = new Routine(parameters, tree.block(steps));
    const build = tree.addExpression(new Arrow(routine, false, false));
    return invoke(tree, build, new IdList<Expression>());
}

// An array with the zero value of its element type everywhere. Each array inside is an object of its own.
export function zeroArray(tree: mut<Tree>, shapes: Shapes, shape: ArrayShape): ExpressionId {
    const array = emptyArray(tree, shape);
    if (shape.half || shape.packed || shape.length === 0) {
        return array;
    }
    const element = shapes.at(shape.element);
    if (!is<ArrayShape>(element)) {
        const fill = member(tree, array, "fill");
        const value = zero(tree, element);
        return invoke1(tree, fill, value);
    }
    const inner = zeroArray(tree, shapes, element);
    return rows(tree, shape, array, inner);
}
