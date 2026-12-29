import type { TypeId } from "@types/rows/type-rows";
import { IdList } from "@base/identity/list";
import { Error, is, type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { ArrayShape, HandleShape, ObjectShape, UnionShape } from "../../layout/model/shape.js";
import { type Expression } from "../../tree/expression.js";
import { type ExpressionId, invoke, invoke1, member, nothing, reference } from "../frame/expression.js";

import type { Link } from "../frame/link.js";

// Whether a copy can be the value itself.
export function same(layout: Layout, type: TypeId): boolean {
    // Copying a native handle preserves identity even when its hidden payload changes.
    return layout.fixed.fixed(type) || is<HandleShape>(layout.shapes.at(type));
}

// The function that copies a value which is not its own copy.
function copier(link: mut<Link>, layout: Layout, type: TypeId): ExpressionId {
    const shape = layout.shapes.at(type);
    if (is<ObjectShape>(shape) || is<UnionShape>(shape) || is<ArrayShape>(shape)) {
        const own = link.copy(type);
        return reference(link.tree, own);
    }
    throw new Error("The type has no copy");
}

// The function that copies a value of the type, or `null` if the copy can be the value itself.
export function copierOf(link: mut<Link>, layout: Layout, type: TypeId): ExpressionId {
    return same(layout, type) ? nothing(link.tree) : copier(link, layout, type);
}

// An independent value.
export function copied(link: mut<Link>, layout: Layout, type: TypeId, value: ExpressionId): ExpressionId {
    if (same(layout, type)) {
        return value;
    }
    const shape = layout.shapes.at(type);
    if (!is<ArrayShape>(shape)) {
        const callee = copier(link, layout, type);
        return invoke1(link.tree, callee, value);
    }
    if (same(layout, shape.element)) {
        const slice = member(link.tree, value, "slice");
        return invoke(link.tree, slice, new IdList<Expression>());
    }
    const element = copier(link, layout, shape.element);
    const map = member(link.tree, value, "map");
    return invoke1(link.tree, map, element);
}
