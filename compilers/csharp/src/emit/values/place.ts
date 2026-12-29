import type { TypeId } from "@types/rows/type-rows";
import { elementOf } from "./array.js";
import { FieldPath, SavedIndex, ArmPath } from "@program/targets/control/events";
import { SharedField } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { className } from "../../layout/platform.js";
import { armType } from "../../layout/shape.js";
import { discard } from "../statements/statement.js";
import { absence, armTag } from "../../layout/union.js";
import { Reference, Syntax, FieldAccess } from "../../tree/expression.js";
import { constantOperand } from "./constant.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Component } from "@program/targets/control/events";

export function projection(frame: mut<Frame>, source: Source, part: Component, receiver: uint32): uint32 {
    if (is<FieldPath>(part)) {
        const field = part.index;
        const target = armType(source.layout.shapes, part.type);
        frame.type = target;
        return fieldOf(frame, receiver, field);
    }
    if (is<SharedField>(part)) {
        return frame.add(new Syntax(["", "." + className(part.name)], [receiver]));
    }
    if (is<ArmPath>(part)) {
        return armOf(frame, source, receiver, part.type);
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
        return elementOf(frame, receiver, index, false, true);
    }
    if (frame.routine.expressionTypes[receiver].address) {
        frame.type = armType(source.layout.shapes, part.type);
        return frame.add(new Syntax(["", ".Value"], [receiver]));
    }
    return receiver;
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
    if (owner.keyword === "global::Tsonic.Runtime.UnionLoan") {
        if (absence(source.program, arm)) {
            if (!is<Reference>(frame.routine.expressions[receiver])) {
                discard(frame, receiver);
            }
            return frame.add(new Syntax(["default(byte)"], []));
        }
        const spelling = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
        const method = type.scalar ? "Read" : "As";
        return frame.add(new Syntax(["", `.${method}<${spelling}>()`], [receiver]));
    }
    const tag = armTag(source.program, arm);
    return frame.add(new Syntax(["", `.Data.a${tag}`], [receiver]));
}
