import { plainInvoke } from "../adapters/view.js";

import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { is, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { absence, tagged } from "../../layout/union.js";
import { concat } from "../../platform/format.js";
import { type Expression, Load } from "../../tree/expression.js";
import { intrinsicPointer, intrinsicStringSpan } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import type { Type } from "../../tree/type.js";
import {
    type ExpressionId,
    integer,
    invoke,
    invoke1,
    load,
    member,
    named,
    typeValue,
    shown,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { armType, valueType, spanArm } from "../types/typing.js";

// Lowering §30.1. A field and its consuming method use the same arm name.

export function fieldChoice(link: Link, type: TypeId): boolean {
    return !link.inDevice() && tagged(link.program, type) && link.names.structs.at(type).readName !== null;
}

function armName(link: Link, union: TypeId, arm: TypeId): string {
    return link.names.structs.arm(link.names.families.groups.layout(union), link.names.families.arm(union, arm));
}

export function itemName(link: Link, union: TypeId, arm: TypeId): string {
    return concat("item_", armName(link, union, arm));
}
export function viewName(link: Link, union: TypeId, arm: TypeId, test: boolean): string {
    return concat(test ? "is_" : "read_", armName(link, union, arm));
}

export function takeName(link: Link, union: TypeId, arm: TypeId): string {
    return concat("take_", armName(link, union, arm));
}

// The typed pending stack consumes an OwnedPointer. A scheduled step
// retains the box until its nested steps have all finished.
export function scheduledBox(link: Link, union: TypeId): boolean {
    return !fieldChoice(link, union) || !link.names.structs.pending.has(union);
}

export function boxedType(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    if (scheduledBox(link, union)) {
        return armType(link, arm);
    }
    const owner = link.library("std.memory", "OwnedPointer");
    const inner = valueType(link, arm);
    return link.typeOf1(owner, inner);
}

export function ownerPlace(link: mut<Link>, union: TypeId, arm: TypeId, place: ExpressionId): ExpressionId {
    if (!link.layout.boxes.has(arm)) {
        return place;
    }
    return scheduledBox(link, union) ? shown(link.tree, place, "at") : load(link.tree, place, null);
}

export function fieldValue(link: mut<Link>, union: TypeId, value: ExpressionId, arm: TypeId): ExpressionId {
    const armField = itemName(link, union, arm);
    const optional = member(link.tree, value, armField);
    return shown(link.tree, optional, "value");
}

// A projected place needs a pointer only when the arm does not carry the whole read by itself.
export function readField(link: mut<Link>, arm: TypeId, place: ExpressionId): ExpressionId {
    if (spanArm(link, arm)) {
        return plainInvoke(link, intrinsicStringSpan, place);
    }
    if (loanForm(link.program, arm, false).whole) {
        return place;
    }
    const row = link.tree.expressions.at(place);
    if (is<Load>(row) && row.change !== null && row.change === false) {
        return row.pointer;
    }
    const pointer = link.tree.addExpression(intrinsicPointer);
    const input = named(link.tree, "to", place);
    return invoke1(link.tree, pointer, input);
}

export function makeFields(
    link: mut<Link>,
    union: TypeId,
    form: Id<Type>,
    arm: TypeId,
    item: ExpressionId,
): ExpressionId {
    let inputs = new IdList<Expression>();
    const representative = link.names.families.groups.layout(union);
    const member = link.names.families.arm(union, arm);
    const tag = link.names.families.tag(link.program, union, arm);
    inputs.append(integer(link.tree, tag));
    for (let i: uint32 = 0; i < link.program.types.memberCount(representative); i += 1) {
        const type = link.program.types.member(representative, i);
        if (absence(link.program, type)) {
            continue;
        }
        // A consumed absent owner supplies its None once, to the first empty field.
        if (absence(link.program, arm) && inputs.count() === 1) {
            inputs.append(item);
        } else if (!member.same(type)) {
            inputs.append(link.tree.addExpression(absent));
        } else if (link.tree.form(item).contextual) {
            const width = valueType(link, arm);
            const callee = typeValue(link.tree, width);
            inputs.append(invoke1(link.tree, callee, item));
        } else {
            inputs.append(item);
        }
    }
    const constructor = typeValue(link.tree, form);
    return invoke(link.tree, constructor, inputs);
}

export function insertField(link: mut<Link>, union: TypeId, arm: TypeId, item: ExpressionId): ExpressionId {
    const form = valueType(link, union);
    let value = item;
    if (link.layout.boxes.has(arm)) {
        const type = boxedType(link, union, arm);
        const make = typeValue(link.tree, type);
        value = invoke1(link.tree, make, item);
    }
    return makeFields(link, union, form, arm, value);
}
