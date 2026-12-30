import { fieldStorage } from "../types/struct.js";
import { fieldAt } from "../../layout/class.js";
import type { TypeId } from "@types/rows/type-rows";
import { elementOf } from "./array.js";
import { FieldPath, SavedIndex, ArmPath } from "@program/targets/control/events";
import { SharedField } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { armType } from "../../layout/shape.js";
import { discard, loaded } from "../frame/frame.js";
import { absence, armTag } from "../../layout/union.js";
import { Reference, Syntax, FieldAccess, Conditional } from "../../tree/expression.js";
import { constantOperand } from "./constant.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Component } from "@program/targets/control/events";

export function projection(
    frame: mut<Frame>,
    source: Source,
    part: Component,
    receiver: uint32,
    owner: TypeId,
): uint32 {
    const base = is<FieldPath | SharedField | ArmPath | SavedIndex>(part) ? loaded(frame, receiver) : receiver;
    if (is<FieldPath>(part)) {
        const field = part.index;
        const target = fieldStorage(source.layout, fieldAt(source.program, owner, field));
        frame.type = target;
        return fieldOf(frame, base, field);
    }
    if (is<SharedField>(part)) {
        return sharedField(frame, source, base, part);
    }
    if (is<ArmPath>(part)) {
        return armOf(frame, source, base, part.type);
    }
    if (is<SavedIndex>(part)) {
        const key = part.index;
        const item = is<BindingRef>(key)
            ? new Reference(frame.homes.local(key))
            : constantOperand(source.layout.shapes, key);
        if (item === null) {
            throw new Error("No operand for a saved index");
        }
        const index = frame.add(move(item));
        frame.type = armType(source.layout.shapes, part.type);
        return elementOf(frame, base, index, false, true);
    }
    if (frame.routine.expressionTypes[base].address) {
        frame.type = armType(source.layout.shapes, part.type);
        return frame.add(new Syntax(["", ".Value"], [base]));
    }
    return base;
}

export function fieldOf(frame: mut<Frame>, receiver: uint32, position: uint32): uint32 {
    const owner = frame.routine.expressionTypes[receiver];
    const base = owner.indirect ? frame.add(new Syntax(["", `.Data<${owner.keyword}>()`], [receiver])) : receiver;
    return frame.add(new FieldAccess(base, owner.keyword, position));
}

export function armOf(frame: mut<Frame>, source: Source, receiver: uint32, arm: TypeId): uint32 {
    const owner = frame.routine.expressionTypes[receiver];
    const type = armType(source.layout.shapes, arm);
    frame.type = type;
    if (absence(source.program, arm)) {
        if (!is<Reference>(frame.routine.expressions[receiver])) {
            discard(frame, receiver);
        }
        return frame.add(new Syntax(["default(byte)"], []));
    }
    if (owner.keyword === "global::Tsonic.Runtime.UnionLoan") {
        const spelling = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
        const method = type.scalar ? "Read" : "As";
        return frame.add(new Syntax(["", `.${method}<${spelling}>()`], [receiver]));
    }
    const tag = armTag(source.program, arm);
    return frame.add(new Syntax(["", `.Data.a${tag}`], [receiver]));
}

export function sharedField(frame: mut<Frame>, source: Source, receiver: uint32, part: SharedField): uint32 {
    const native = frame.routine.expressionTypes[receiver];
    const tagged = native.union || native.keyword === "global::Tsonic.Runtime.UnionLoan";
    const target = armType(source.layout.shapes, part.type);
    let value: uint32 | null = null;
    let base = receiver;
    if (tagged && !is<Reference>(frame.routine.expressions[receiver])) {
        base = is<FieldAccess>(frame.routine.expressions[receiver])
            ? frame.hold(receiver, "ref ")
            : frame.keep(receiver);
    }
    let i = rowCount(part.members);
    while (i !== 0) {
        i -= 1;
        const member = rowAt(part.members, i);
        const field = member.field;
        if (field === null) {
            continue;
        }
        const arm = member.type;
        const owner = armType(source.layout.shapes, arm);
        if (!tagged && owner.keyword !== native.keyword) {
            continue;
        }
        const item = tagged ? armOf(frame, source, base, arm) : base;
        frame.requests.required.requireField(arm.position, field);
        frame.type = target;
        const current = fieldOf(frame, item, field);
        if (value === null) {
            value = current;
        } else {
            const tag = armTag(source.program, arm);
            const condition = frame.add(new Syntax(["", `.Tag == ${tag}U`], [base]));
            let selected = new Conditional(condition, current, value);
            selected.byRef = true;
            value = frame.add(move(selected));
        }
    }
    if (value === null) {
        throw new Error("No physical field in the selected union projection");
    }
    return value;
}
