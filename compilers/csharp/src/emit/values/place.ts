import { elementOf } from "./array.js";
import { FieldPath, SavedIndex, ArmPath } from "@program/targets/control/events";
import { SharedField } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { className } from "../../layout/platform.js";
import { armType } from "../../layout/shape.js";
import { armTag } from "../../layout/union.js";
import { Reference, Syntax, FieldAccess } from "../../tree/expression.js";
import { constantOperand } from "./constant.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Component } from "@program/targets/control/events";

export function projection(frame: mut<Frame>, source: Source, part: Component, receiver: uint32): uint32 {
    if (is<FieldPath>(part)) {
        const parent = frame.routine.expressionTypes[receiver];
        const field = part.index;
        const target = armType(source.layout.shapes, part.type);
        frame.type = target;
        return frame.add(new FieldAccess(receiver, parent.keyword, field));
    }
    if (is<SharedField>(part)) {
        return frame.add(new Syntax(["", "." + className(part.name)], [receiver]));
    }
    if (is<ArmPath>(part)) {
        const tag = armTag(source.program, part.type);
        frame.type = armType(source.layout.shapes, part.type);
        return frame.add(new Syntax(["", `.Data.a${tag}`], [receiver]));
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
        return elementOf(frame, receiver, index, false);
    }
    return receiver;
}
