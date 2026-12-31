import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import {
    type Initializer,
    type AppendRange,
    type FieldGroup,
    type ExpressionKind,
    Projection,
} from "@core/bodies/expressions";
import { type Use, MoveValue, type Suspension } from "@program/targets/control/events";
import type { BindingRef } from "@core/bodies/structure";
import { Reference, Syntax, type Expression } from "../../tree/expression.js";
import { kindList } from "@types/domains/domains";
import { Evaluate, Assign, Declare } from "../../tree/statement.js";
import { fieldStorage } from "../types/struct.js";
import { fieldOf } from "../values/place.js";
import { completeAt } from "../cleanup/entries.js";
import { enumerate } from "../values/array.js";
import { rowCount, rowAt } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import { observe } from "./places.js";
import { fieldAt } from "../../layout/class.js";
import { deliverValue } from "../values/union.js";

export function installField(
    frame: mut<Frame>,
    source: Source,
    item: Initializer<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
    const slot = frame.homes.local(receiver);
    const outer = frame.type;
    const owner = frame.routine.variables[slot].type;
    const type = source.body.binding(receiver).type;
    frame.type = owner;
    const targetValue = frame.add(new Reference(slot));
    const list = source.program.types.kind(type).same(kindList);
    if (list && owner.listForm !== "array") {
        const append = frame.add(new Syntax(["", ".Add(", ")"], [targetValue, value]));
        frame.emit(new Evaluate(append));
    } else {
        const access = owner.inlineStorage.isEmpty() ? "" : ".Part()";
        frame.type = owner.block
            ? frame.routine.expressionTypes[value]
            : fieldStorage(source.layout, type, item.position);
        const target = !owner.block
            ? fieldOf(frame, targetValue, item.position)
            : owner.inlineStorage.isEmpty() && owner.listForm.isEmpty()
              ? frame.add(new Syntax(["", `.Element(${item.position}U)`], [targetValue]))
              : frame.add(new Syntax(["", `${access}[${item.position}]`], [targetValue]));
        frame.emit(new Assign(target, value, "="));
    }
    frame.type = outer;
    completeAt(frame, source, item.install);
}

export function appendRange(
    frame: mut<Frame>,
    source: Source,
    item: AppendRange<Use>,
    value: uint32,
    store: uint32,
): void {
    const receiver = frame.add(new Reference(store));
    const target = frame.routine.variables[store].type;
    const input = frame.routine.expressionTypes[value];
    const ownedInput = is<MoveValue>(item.source.access) && input.block && input.listForm.isEmpty();
    const method = ownedInput ? "AppendOwned" : "Append";
    const values = ownedInput || !item.whole ? value : enumerate(frame, value);
    const call =
        target.listForm === "list"
            ? frame.add(new Syntax([`ListOps.${method}(`, `, ${item.remaining}U, `, ")"], [receiver, values]))
            : frame.add(new Syntax(["", `.${method}(${item.remaining}U, `, ")"], [receiver, values]));
    frame.emit(new Evaluate(call));
    completeAt(frame, source, item.install);
}

export function stageGroup(frame: mut<Frame>, group: FieldGroup<Use>, value: uint32): void {
    const binding = frame.homes.local(group.binding);
    const current: borrow<Expression> = frame.routine.expressions[value];
    if (!is<Reference>(current) || current.constant || current.slot !== binding) {
        frame.emit(new Declare(binding, value, false));
    }
    if (rowCount(group.parts) !== 0) {
        const outer = frame.type;
        frame.type = frame.routine.variables[binding].type;
        const owner = frame.add(new Reference(binding));
        for (let i: uint32 = 0; i < rowCount(group.parts); i += 1) {
            const part = frame.homes.local(rowAt(group.parts, i));
            frame.type = frame.routine.variables[part].type;
            const field = fieldOf(frame, owner, i);
            frame.emit(new Declare(part, field, false));
        }
        frame.type = outer;
    }
}

export function groupValue(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    item: Initializer<Use>,
    receiver: BindingRef,
): uint32 | null {
    const use: borrow<Use> = item.value;
    const saved = use.save;
    let unpacked = false;
    for (let k: uint32 = 0; saved !== null && k < rowCount(group.parts); k += 1) {
        if (rowAt(group.parts, k).position === saved.position) {
            unpacked = true;
            break;
        }
    }
    let expression: uint32;
    if (unpacked && saved !== null) {
        const slot = frame.homes.local(saved);
        const outer = frame.type;
        frame.type = frame.routine.variables[slot].type;
        const part = frame.add(new Reference(slot));
        const entry = source.body.expression(use.expression);
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = entry.kind;
        if (is<Projection<Use>>(node)) {
            completeAt(frame, source, node.base.handoff);
        }
        expression = observe(frame, source, use, part);
        completeAt(frame, source, use.observe);
        const owner = source.body.binding(receiver).type;
        const field = fieldAt(source.program, owner, item.position);
        if (field.content.owned()) {
            expression = deliverValue(frame, source, source.body.binding(saved).type, field.type, expression);
        }
        frame.type = outer;
        return expression;
    }
    return null;
}
