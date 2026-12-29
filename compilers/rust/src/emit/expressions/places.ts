import { is, Error, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { FieldPath, SavedIndex, ArmPath, Deref, Lend, CopyValue } from "@program/targets/control/events";
import { Address, Cloned, Element, Field, Global, Load } from "../../tree/expression.js";
import { Hold } from "../../tree/statement.js";
import { fieldPath } from "../../layout/packed.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import { ArmSource, selectArm, common } from "../values/arm.js";
import { eventAt } from "../frame/events.js";
import { applyChanges } from "../cleanup/ends.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Location, Use } from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";

export function location(frame: mut<Frame>, place: Location): ExpressionId {
    const root = place.root;
    const value = is<BindingRef>(root)
        ? frame.local(root)
        : frame.expression(new Global(root.position, false, frame.link.layout.lazyConstants.at(root.position) !== 0));
    return selectPlace(frame, place, value);
}
export function selectPlace(frame: mut<Frame>, place: Location, value: ExpressionId): ExpressionId {
    const root = place.root;
    let type = is<BindingRef>(root) ? frame.body.binding(root).type : frame.link.program.constant(root).type;
    const forms = new Forms(frame.link.program, frame.link.layout);
    let result = value;
    let first: uint32 = 0;
    if (is<BindingRef>(root) && rowCount(place.path) > 0 && frame.body.binding(root).storage.partial) {
        const head = rowAt(place.path, 0);
        if (is<FieldPath>(head)) {
            const part = frame.part(root, head.index);
            result = frame.link.tree.read(part);
            type = head.type;
            first = 1;
        }
    }
    for (let i: uint32 = first; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (is<FieldPath>(part)) {
            const name = fieldPath(frame.link.program, frame.link.layout.fields, type, part.index);
            result = frame.expression(new Field(result, name));
        } else if (is<SavedIndex>(part)) {
            const key = part.index;
            const index = is<BindingRef>(key) ? frame.local(key) : constant(frame.link.tree, forms, key);
            if (index === null) throw new Error("Missing Rust array selector");
            result = frame.expression(new Element(result, index, false, null, part.bound !== null));
        } else if (is<Deref>(part)) {
            result = frame.expression(new Load(result, true));
        } else {
            const owner = new ArmSource(type, result, false, false);
            const arm = is<ArmPath>(part)
                ? selectArm(frame.link.tree, forms, owner, part.type)
                : common(frame.link.tree, forms, owner, part);
            if (arm === null) throw new Error("Missing Rust projection");
            result = arm;
        }
        type = part.type;
    }
    return result;
}

export function observe(frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const observation = eventAt(frame.body, use.observe);
    applyChanges(frame, observation.changes);
    if (is<Lend>(use.access)) {
        if (use.activation !== null) return value;
        return frame.expression(new Address(value, use.mode.mutable(), frame.link.tree.isReference(value)));
    }
    if (
        is<CopyValue>(use.access) &&
        !use.last &&
        !frame.link.layout.bitwise(frame.body.expression(use.expression).type) &&
        use.place !== null
    ) {
        return frame.expression(new Cloned(value));
    }
    return value;
}

export function save(frame: mut<Frame>, id: BindingRef, value: ExpressionId): ExpressionId {
    const home = frame.name(id);
    frame.statement(new Hold(home, value));
    return frame.local(id);
}
