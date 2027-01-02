import { whichConstructor } from "../adapters/apply.js";
import { runtimeEmptyChange } from "../../runtime/catalog.js";
import { plainInvoke } from "../adapters/view.js";

import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { absence, tagged } from "../../layout/union.js";
import { concat } from "../../platform/format.js";
import { type Expression, Load } from "../../tree/expression.js";
import { intrinsicPointer, intrinsicStringSpan, intrinsicStaticOrigin, intrinsicAny } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { Type } from "../../tree/type.js";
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
import { armType, declaredType, valueType, spanArm, ownReads, readsLoans } from "../types/typing.js";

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
    if (link.names.families.changes.separate(representative)) {
        inputs.append(whichConstructor(link, tag));
        inputs.append(item);
        const active = typeValue(link.tree, form);
        return invoke(link.tree, active, inputs);
    }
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

// Inference sees only the supplied alternative. Other slots contain no places.
function activeType(link: mut<Link>, union: TypeId, arm: TypeId, declared: TypeId | null): Id<Type> {
    const type = declaredType(link, declared, union);
    const width = link.names.families.changes.count(union);
    if (width === 0) {
        return type;
    }
    const from = link.tree.types.at(type).inputs;
    const name = link.tree.types.at(type).name;
    const first = from.count - width;
    const reads = ownReads(link, union);
    const member = link.names.families.arm(union, arm);
    const representative = link.names.families.groups.layout(union);
    let index: uint32 = 0;
    while (
        index < link.program.types.memberCount(representative) &&
        !link.program.types.member(representative, index).same(member)
    ) {
        index += 1;
    }
    if (index === link.program.types.memberCount(representative)) {
        throw new Error("Missing alternative of a mutable union");
    }
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < first; i += 1) {
        if (reads && i + 1 === first) {
            const present = readsLoans(link, arm);
            inputs.append(link.plain(present ? intrinsicAny : intrinsicStaticOrigin));
        } else {
            inputs.append(link.tree.types.item(from, i));
        }
    }
    for (let i: uint32 = 0; i < width; i += 1) {
        if (link.names.families.changes.supplies(representative, index, i)) {
            inputs.append(link.plain(intrinsicAny));
        } else {
            const empty = link.runtime(runtimeEmptyChange);
            inputs.append(link.plain(empty));
        }
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function insertField(
    link: mut<Link>,
    union: TypeId,
    arm: TypeId,
    item: ExpressionId,
    declared: TypeId | null,
): ExpressionId {
    const form = activeType(link, union, arm, declared);
    let value = item;
    if (link.layout.boxes.has(arm)) {
        const type = boxedType(link, union, arm);
        const make = typeValue(link.tree, type);
        value = invoke1(link.tree, make, item);
    }
    return makeFields(link, union, form, arm, value);
}
