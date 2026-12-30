import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { SharedField } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldName } from "../../layout/class.js";
import { loanForm } from "../../layout/loan.js";
import { armTag, onlyArm } from "../../layout/union.js";
import { Choice } from "../../tree/expression.js";
import { operatorEqual } from "../../tree/operator.js";
import { exposed, heldAs, heldChange, heldRead, holding, type Frame } from "../frame/frame.js";
import { binary, integer, load, member, method0, type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { followed } from "../slots/moved.js";
import { nativeChoice, readChoice, recordChoice, testChoice } from "../values/choice.js";
import { fieldValue } from "../values/fields.js";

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
        return readChoice(link, base.type, base.value, type);
    }
    const source =
        onlyArm(link.program, base.type) !== null
            ? method0(link.tree, base.value, "value")
            : fieldValue(link, base.value, type);
    if (base.read && !loanForm(link.program, type, false).whole) {
        return load(link.tree, source, false);
    }
    return link.layout.boxes.has(type) ? method0(link.tree, source, "at") : source;
}

export function sharedPlace(frame: mut<Frame>, base: UnionBase, field: SharedField, change: boolean): ExpressionId {
    const count = rowCount(field.members);
    const once = count === 1 || followed(frame.link.tree, base.value) ? base.value : frame.temporary(base.value, true);
    const source = new UnionBase(base.type, once, base.read);
    const variant = !source.read && recordChoice(frame.link, source.type);
    const held = change ? heldChange : heldRead;
    let address: ExpressionId | null = null;
    for (let i: uint32 = count; i > 0; i -= 1) {
        const arm = rowAt(field.members, i - 1);
        const position = arm.field;
        if (position === null) {
            throw new Error("Missing selected position of a shared field");
        }
        const item = armPlace(frame.link, source, arm.type);
        const row = fieldAt(frame.link.program, arm.type, position);
        const name = fieldName(frame.link.program, arm.type, row.name);
        const stored = member(frame.link.tree, item, name);
        const representation = heldAs(frame.link, row.type, row.content);
        const value = exposed(frame.link, stored, representation);
        if (count === 1) {
            return value;
        }
        const pointer = holding(frame.link, value, held);
        if (address === null) {
            address = pointer;
        } else {
            let test: ExpressionId;
            if (variant) {
                test = testChoice(frame.link, source.type, once, arm.type);
            } else {
                const tag = member(frame.link.tree, once, "tag");
                const expected = integer(frame.link.tree, armTag(frame.link.program, arm.type));
                test = binary(frame.link.tree, operatorEqual, tag, expected);
            }
            address = frame.link.tree.addExpression(new Choice(test, pointer, address));
        }
    }
    if (address === null) {
        throw new Error("Missing alternatives of a shared field");
    }
    return load(frame.link.tree, address, change);
}
