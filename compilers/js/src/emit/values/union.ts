import type { Link } from "../frame/link.js";
import type { Types } from "@types/formation/formation";
import { IdList } from "@base/identity/list";
import type { Source } from "../frame/source.js";
import type { TypeId } from "@types/rows/type-rows";
import { type borrow, Error, is, type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { formNull, formObject, UnionShape } from "../../layout/model/shape.js";
import { Choice, FieldValue } from "../../tree/expression.js";
import { keywordNull } from "../../tree/literal.js";
import { operatorAnd, operatorEqual, operatorNotEqual, operatorTypeof } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import { binary, type ExpressionId, member, object, text, unary } from "../frame/expression.js";

export function present(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    const nothing = tree.addExpression(keywordNull);
    return binary(tree, operatorNotEqual, value, nothing);
}

// Whether the arm is active. The value can be used more than once.
export function active(link: mut<Link>, layout: Layout, union: TypeId, value: ExpressionId, arm: TypeId): ExpressionId {
    const form = layout.shapes.form(arm);
    if (form.same(formNull)) {
        const nothing = link.tree.addExpression(keywordNull);
        return binary(link.tree, operatorEqual, value, nothing);
    }
    const shape = layout.shapes.at(union);
    if (!is<UnionShape>(shape)) {
        throw new Error("Expected a union");
    }
    const absent = shape.nullable;
    if (shape.tagged) {
        const tag = member(link.tree, value, "tag");
        const wanted = link.tag(arm, layout.tags.at(arm));
        const same = binary(link.tree, operatorEqual, tag, wanted);
        if (!absent) {
            return same;
        }
        const there = present(link.tree, value);
        return binary(link.tree, operatorAnd, there, same);
    }
    if (absent && shape.count === 2) {
        return present(link.tree, value);
    }
    const kind = unary(link.tree, operatorTypeof, value);
    const wanted = text(link.tree, form.label);
    const same = binary(link.tree, operatorEqual, kind, wanted);
    // `typeof null` is "object" as well.
    if (!absent || !form.same(formObject)) {
        return same;
    }
    const there = present(link.tree, value);
    return binary(link.tree, operatorAnd, there, same);
}

// A value of one arm in a union with tags.
function tagged(tree: mut<Tree>, tag: ExpressionId, value: ExpressionId): ExpressionId {
    let fields = new IdList<FieldValue>();
    fields.append(tree.fields.add(new FieldValue("tag", tag)));
    fields.append(tree.fields.add(new FieldValue("value", value)));
    return object(tree, fields);
}

// An untagged source may need a test per possible arm. Unwrapping needs a test only for absence.
export function widensByArm(layout: Layout, from: TypeId, to: TypeId): boolean {
    return (
        layout.shapes.tagged(from) !== layout.shapes.tagged(to) &&
        (layout.shapes.nullable(from) || is<UnionShape>(layout.shapes.at(from)))
    );
}

export function untagged(tree: mut<Tree>, value: ExpressionId, nullable: boolean): ExpressionId {
    const inside = member(tree, value, "value");
    if (!nullable) {
        return inside;
    }
    const there = present(tree, value);
    const nothing = tree.addExpression(keywordNull);
    return tree.addExpression(new Choice(there, inside, nothing));
}

function widenArm(link: mut<Link>, layout: Layout, arm: TypeId, value: ExpressionId): ExpressionId {
    if (layout.shapes.form(arm).same(formNull)) {
        return value;
    }
    const tag = link.tag(arm, layout.tags.at(arm));
    return tagged(link.tree, tag, value);
}

// A value of one arm as a value of the union.
export function inUnion(
    link: mut<Link>,
    layout: Layout,
    union: TypeId,
    arm: TypeId,
    value: ExpressionId,
): ExpressionId {
    if (!layout.shapes.tagged(union)) {
        return value;
    }
    return widenArm(link, layout, arm, value);
}

export function widen(link: mut<Link>, source: Source, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const layout: borrow<Layout> = source.layout;
    if (layout.shapes.tagged(from) === layout.shapes.tagged(to)) {
        return value;
    }
    if (layout.shapes.tagged(from)) {
        return untagged(link.tree, value, layout.shapes.nullable(from));
    }
    const shape = layout.shapes.at(from);
    if (!is<UnionShape>(shape)) {
        return inUnion(link, layout, to, from, value);
    }
    const types: borrow<Types> = source.program.types;
    let result = widenArm(link, layout, types.alternative(from, shape.count - 1), value);
    for (let i = shape.count - 1; i > 0; i -= 1) {
        const arm = types.alternative(from, i - 1);
        const yes = widenArm(link, layout, arm, value);
        const test = active(link, layout, from, value, arm);
        result = link.tree.addExpression(new Choice(test, yes, result));
    }
    return result;
}
