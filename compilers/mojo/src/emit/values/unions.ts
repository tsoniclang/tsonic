import { IdList } from "@base/identity/list";
import { spanArm } from "../types/typing.js";
import { Error, move, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, rowAt, rowCount, type List } from "@platform/list";
import { Member, type SharedField } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt } from "../../layout/class.js";
import { loanForm } from "../../layout/loan.js";
import { onlyArm } from "../../layout/union.js";
import { Invoke, type Expression, Choice } from "../../tree/expression.js";
import { operatorEqual } from "../../tree/operator.js";
import { type Frame } from "../frame/frame.js";
import { exposed, heldAs, heldChange, heldRead, holding } from "../frame/held.js";
import { binary, integer, load, member, type ExpressionId, shown } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { followed } from "../slots/moved.js";
import { nativeChoice, readChoice, recordChoice, testChoice } from "./choice.js";
import { fieldValue, fieldChoice, ownerPlace } from "./fields.js";

export class UnionBase implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: ExpressionId;
    readonly read: boolean;

    constructor(type: TypeId, value: ExpressionId, read: boolean) {
        this.type = type;
        this.value = value;
        this.read = read;
    }
}

export function armPlace(link: mut<Link>, base: UnionBase, type: TypeId): ExpressionId {
    if (nativeChoice(link, base.type) || (!base.read && recordChoice(link, base.type))) {
        return readChoice(link, base.type, base.value, type, false);
    }
    if (base.read && spanArm(link, type) && onlyArm(link.program, base.type) !== null) {
        const callee = member(link.tree, base.value, "value");
        const run = link.tree.expressions.run(new IdList<Expression>());
        return link.tree.addSpan(new Invoke(callee, run, false));
    }
    const source =
        onlyArm(link.program, base.type) !== null
            ? shown(link.tree, base.value, "value")
            : base.read && fieldChoice(link, base.type)
              ? readChoice(link, base.type, base.value, type, true)
              : fieldValue(link, base.type, base.value, type);
    if (base.read && !spanArm(link, type) && !loanForm(link.program, type, false).whole) {
        return load(link.tree, source, false);
    }
    return base.read ? source : ownerPlace(link, base.type, type, source);
}

// The members that can be the value here. The checked test of a shape has excluded those without the field.
function present(field: SharedField): List<Member> {
    let found = createList<Member>();
    for (let i: uint32 = 0; i < rowCount(field.members); i += 1) {
        const row: Member = rowAt(field.members, i);
        if (row.field !== null) {
            appendRow(found, row);
        }
    }
    return move(found);
}

function memberAddress(link: mut<Link>, base: UnionBase, type: TypeId, position: uint32): ExpressionId {
    const item = armPlace(link, base, type);
    const row = fieldAt(link.program, type, position);
    const name = link.names.structs.field(type, row.name);
    const stored = member(link.tree, item, name);
    const representation = heldAs(link, row.type, row.content);
    return exposed(link, stored, representation);
}

export function holdsArm(link: mut<Link>, base: UnionBase, type: TypeId): ExpressionId {
    const view = base.read && fieldChoice(link, base.type);
    if (view || nativeChoice(link, base.type) || recordChoice(link, base.type)) {
        return testChoice(link, base.type, base.value, type, view);
    }
    const tag = member(link.tree, base.value, "tag");
    const expected = integer(link.tree, link.names.families.tag(link.program, base.type, type));
    return binary(link.tree, operatorEqual, tag, expected);
}

export function sharedPlace(frame: mut<Frame>, base: UnionBase, field: SharedField, change: boolean): ExpressionId {
    const arms = present(field);
    const count = rowCount(arms);
    const once = count === 1 || followed(frame.link.tree, base.value) ? base.value : frame.temporary(base.value, true);
    const source = new UnionBase(base.type, once, base.read);
    let address: ExpressionId | null = null;
    for (let i: uint32 = count; i > 0; i -= 1) {
        const arm = rowAt(arms, i - 1);
        const position = arm.field;
        if (position === null) {
            continue;
        }
        const value = memberAddress(frame.link, source, arm.type, position);
        if (count === 1) {
            return value;
        }
        const pointer = holding(frame.link, value, change ? heldChange : heldRead);
        if (address === null) {
            address = pointer;
        } else {
            const test = holdsArm(frame.link, source, arm.type);
            address = frame.link.tree.addExpression(new Choice(test, pointer, address));
        }
    }
    if (address === null) {
        throw new Error("Missing alternatives of a shared field");
    }
    return load(frame.link.tree, address, change);
}
