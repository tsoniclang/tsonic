import { rowAt, rowCount } from "@platform/list";
import { writeUse } from "./expression.js";
import { eventAt } from "../frame/events.js";
import { applyChanges } from "../cleanup/ends.js";
import { Declare, Evaluate, Assign } from "../../tree/statement.js";
import { Reference, Syntax, FieldAccess } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Initializer, AppendRange, FieldGroup } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function installField(
    frame: mut<Frame>,
    source: Source,
    item: Initializer<Use>,
    receiver: uint32,
    value: uint32,
): void {
    const owner = frame.routine.expressionTypes[receiver];
    const target = owner.block ? frame.add(new Syntax(["", `[${item.position}]`], [receiver])) :
        frame.add(new FieldAccess(receiver, owner.keyword, item.position));
    frame.emit(new Assign(target, value, "="));
    applyChanges(frame, source, eventAt(source.body, item.install).changes);
}

export function appendRange(
    frame: mut<Frame>,
    source: Source,
    item: AppendRange<Use>,
    value: uint32,
    store: uint32,
): void {
    const receiver = frame.add(new Reference(store));
    const call = frame.add(new Syntax(["", ".AddRange(", ")"], [receiver, value]));
    frame.emit(new Evaluate(call));
    applyChanges(frame, source, eventAt(source.body, item.install).changes);
}

export function installGroup(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    receiver: uint32,
    value: uint32,
): void {
    const binding = frame.homes.local(group.binding);
    frame.emit(new Declare(binding, value, false));
    for (let i: uint32 = 0; i < rowCount(group.fields); i += 1) {
        const item = rowAt(group.fields, i);
        const expression = writeUse(frame, source, item.value);
        installField(frame, source, item, receiver, expression);
    }
}
