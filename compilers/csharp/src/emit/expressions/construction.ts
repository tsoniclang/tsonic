import { Projection, type ExpressionKind } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import { observe } from "./places.js";
import { completeAt } from "../cleanup/entries.js";
import { fieldOf } from "../values/place.js";
import { fieldStorage } from "../types/struct.js";
import { fieldAt } from "../../layout/class.js";
import { unionRead, deliverValue } from "../values/union.js";
import { writeInto, writeStoredLoan } from "./expression.js";
import { kindList } from "@types/domains/domains";
import type { BindingRef } from "@core/bodies/structure";
import { MoveValue } from "@program/targets/control/events";
import { enumerate } from "../values/array.js";
import { rowAt, rowCount } from "@platform/list";
import { writeUse } from "./expression.js";
import { Declare, Evaluate, Assign } from "../../tree/statement.js";
import { Reference, Syntax, type Expression } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Initializer, AppendRange, FieldGroup } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function installField(
    frame: mut<Frame>,
    source: Source,
    item: Initializer<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
    const slot = frame.homes.local(receiver);
    const targetValue = frame.add(new Reference(slot));
    const owner = frame.routine.variables[slot].type;
    const list = source.program.types.kind(source.body.binding(receiver).type).same(kindList);
    if (list && owner.listForm !== "array") {
        const append = frame.add(new Syntax(["", ".Add(", ")"], [targetValue, value]));
        frame.emit(new Evaluate(append));
    } else {
        const access = owner.inlineStorage.isEmpty() ? "" : ".Part()";
        const target = !owner.block
            ? fieldOf(frame, targetValue, item.position)
            : owner.inlineStorage.isEmpty() && owner.listForm.isEmpty()
              ? frame.add(new Syntax(["", `.Element(${item.position}U)`], [targetValue]))
              : frame.add(new Syntax(["", `${access}[${item.position}]`], [targetValue]));
        frame.emit(new Assign(target, value, "="));
    }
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

export function installGroup(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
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
    for (let i: uint32 = 0; i < rowCount(group.fields); i += 1) {
        const item = rowAt(group.fields, i);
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
        } else {
            expression = initialValue(frame, source, item, receiver);
        }
        installField(frame, source, item, receiver, expression);
    }
}

export function initialValue(frame: mut<Frame>, source: Source, item: Initializer<Use>, receiver: BindingRef): uint32 {
    const owner = source.body.binding(receiver).type;
    const fields = source.program.fieldsOf(owner);
    if (fields === null) {
        const type = source.program.types.argument(owner, 0);
        return writeInto(frame, source, item.value, type);
    }
    const field = fieldAt(source.program, owner, item.position);
    if (field.content.owned()) {
        return writeInto(frame, source, item.value, field.type);
    }
    const storage = fieldStorage(source.layout, field);
    if (storage.address) {
        return writeStoredLoan(frame, source, item.value);
    }
    const value = writeUse(frame, source, item.value);
    return storage.keyword === "global::Tsonic.Runtime.UnionLoan"
        ? unionRead(frame, source, item.value, value)
        : deliverValue(frame, source, source.body.expression(item.value.expression).type, field.type, value);
}
