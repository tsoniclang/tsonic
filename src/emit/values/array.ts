import { IdList } from "@base/identity/list";
import { Error, is, type mut } from "@platform/core";
import { ArrayShape, formBoolean, formNull, ListShape, NumberShape, PlainShape, type Shape, type Shapes, UnionShape, wide } from "../../layout/model/shape.js";
import { runtimeMakeBytes } from "../../runtime/catalog.js";
import type { Binding } from "../../tree/binding.js";
import { Arrow, type Expression } from "../../tree/expression.js";
import { intrinsicArray, intrinsicFloat16Array, intrinsicUint8Array } from "../../tree/intrinsic.js";
import { TruthLiteral, WideLiteral } from "../../tree/literal.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { create1, type ExpressionId, integer, invoke1, list, member, nothing, returning } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

// An array or a list with these elements.
export function arrayOf(link: mut<Link>, shape: ArrayShape | ListShape, items: IdList<Expression>): ExpressionId {
    const values = list(link.tree, items);
    if (is<ArrayShape>(shape) && shape.half) return create1(link.tree, intrinsicFloat16Array, values);
    const bytes = is<ListShape>(shape) ? shape.packed : shape.packed;
    if (!bytes) return values;
    const data = create1(link.tree, intrinsicUint8Array, values);
    return is<ListShape>(shape) ? link.invoke1(runtimeMakeBytes, data) : data;
}

// An array of this length whose elements are written later. One of bytes begins with zeros.
export function emptyArray(tree: mut<Tree>, shape: ArrayShape): ExpressionId {
    const length = integer(tree, shape.length);
    if (shape.half) return create1(tree, intrinsicFloat16Array, length);
    return create1(tree, shape.packed ? intrinsicUint8Array : intrinsicArray, length);
}

function zero(tree: mut<Tree>, element: Shape): ExpressionId {
    if (is<NumberShape>(element)) {
        return wide(element.domain) ? tree.expressions.add(new WideLiteral(0, 0, false)) : integer(tree, 0);
    }
    if (is<UnionShape>(element) && element.nullable) return nothing(tree);
    if (is<PlainShape>(element) && element.form.same(formNull)) return nothing(tree);
    if (is<PlainShape>(element) && element.form.same(formBoolean)) return tree.expressions.add(new TruthLiteral(false));
    throw new Error("The type has no zero value");
}

// () => value
function maker(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    const body = returning(tree, value);
    const parameters = tree.bindings.run(new IdList<Binding>());
    return tree.expressions.add(new Arrow(new Routine(parameters, body), false, false));
}

// An array with the zero value of its element type everywhere. Each array inside is an object of its own.
export function zeroArray(tree: mut<Tree>, shapes: Shapes, shape: ArrayShape): ExpressionId {
    const array = emptyArray(tree, shape);
    if (shape.half || shape.packed || shape.length === 0) return array;
    const element = shapes.at(shape.element);
    const fill = member(tree, array, "fill");
    if (!is<ArrayShape>(element)) {
        const value = zero(tree, element);
        return invoke1(tree, fill, value);
    }
    const none = nothing(tree);
    const places = invoke1(tree, fill, none);
    const inner = zeroArray(tree, shapes, element);
    const make = maker(tree, inner);
    const map = member(tree, places, "map");
    return invoke1(tree, map, make);
}
