import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { absence, armTag, onlyArm, scalar, tagged } from "../../layout/union.js";
import { concat } from "../../platform/format.js";
import { Choice, type Expression, Load } from "../../tree/expression.js";
import { intrinsicOptional, intrinsicPointer, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import type { Type } from "../../tree/type.js";
import { operatorIsNot } from "../../tree/operator.js";
import {
    binary,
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
import { armType, loanType, valueType } from "../types/typing.js";
import { plainInvoke } from "../adapters/view.js";

// Lowering §30.1. A field and its consuming method use the same arm name.

export function fieldChoice(link: Link, type: TypeId): boolean {
    return !link.inDevice() && tagged(link.program, type) && link.names.structs.at(type).readName !== null;
}

export function itemName(link: Link, union: TypeId, arm: TypeId): string {
    return concat("item_", link.names.structs.arm(union, arm));
}
export function takeName(link: Link, union: TypeId, arm: TypeId): string {
    return concat("take_", link.names.structs.arm(union, arm));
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
    const tag = armTag(link.program, arm);
    inputs.append(integer(link.tree, tag));
    for (let i: uint32 = 0; i < link.program.types.memberCount(union); i += 1) {
        const type = link.program.types.member(union, i);
        if (absence(link.program, type)) {
            continue;
        }
        // A consumed absent owner supplies its None once, to the first empty field.
        if (absence(link.program, arm) && inputs.count() === 1) {
            inputs.append(item);
        } else if (!arm.same(type)) {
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

export function insertField(
    link: mut<Link>,
    union: TypeId,
    read: boolean,
    arm: TypeId,
    item: ExpressionId,
): ExpressionId {
    const form = read ? loanType(link, union, false) : valueType(link, union);
    let value = item;
    if (read && !loanForm(link.program, arm, false).whole) {
        value = readItem(link, arm, item);
    } else if (read && !absence(link.program, arm) && !scalar(link.program.types.kind(arm))) {
        // A loan with its own origin and the place in the union are two conversions.
        const optional = link.library("std.collections", "Optional");
        const inner = loanType(link, arm, false);
        const form = link.typeOf1(optional, inner);
        const make = typeValue(link.tree, form);
        value = invoke1(link.tree, make, item);
    } else if (!read && link.layout.boxes.has(arm)) {
        const type = boxedType(link, union, arm);
        const make = typeValue(link.tree, type);
        value = invoke1(link.tree, make, item);
    }
    return makeFields(link, union, form, arm, value);
}

// The loan of `V | null` has no tag. The test for a value gives it, and the optional itself is the item.
export function optionalFields(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const arm = onlyArm(link.program, from);
    if (arm === null) {
        throw new Error("Expected a union with one arm");
    }
    const none = link.tree.addExpression(absent);
    const there = binary(link.tree, operatorIsNot, value, none);
    const number = integer(link.tree, armTag(link.program, arm));
    const zero = integer(link.tree, 0);
    // Mojo gives a choice between two bare numbers the type `Int`.
    const present = plainInvoke(link, intrinsicUInt32, number);
    const missing = plainInvoke(link, intrinsicUInt32, zero);
    let inputs = new IdList<Expression>();
    const tag = link.tree.addExpression(new Choice(there, present, missing));
    inputs.append(tag);
    for (let i: uint32 = 0; i < link.program.types.memberCount(to); i += 1) {
        const type = link.program.types.member(to, i);
        if (!absence(link.program, type)) {
            inputs.append(arm.same(type) ? value : link.tree.addExpression(absent));
        }
    }
    const form = loanType(link, to, false);
    const make = typeValue(link.tree, form);
    return invoke(link.tree, make, inputs);
}

export function readFields(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(member(link.tree, value, "tag"));
    for (let i: uint32 = 0; i < link.program.types.memberCount(to); i += 1) {
        const arm = link.program.types.member(to, i);
        if (absence(link.program, arm)) {
            continue;
        }
        let present = false;
        for (let j: uint32 = 0; j < link.program.types.memberCount(from) && !present; j += 1) {
            present = arm.same(link.program.types.member(from, j));
        }
        if (present) {
            const field = itemName(link, from, arm);
            inputs.append(member(link.tree, value, field));
        } else {
            inputs.append(link.tree.addExpression(absent));
        }
    }
    const form = loanType(link, to, false);
    const make = typeValue(link.tree, form);
    return invoke(link.tree, make, inputs);
}

function readItem(link: mut<Link>, arm: TypeId, value: ExpressionId): ExpressionId {
    const pointer = loanType(link, arm, false);
    const form = link.typeOf1(intrinsicOptional, pointer);
    const make = typeValue(link.tree, form);
    return invoke1(link.tree, make, value);
}
