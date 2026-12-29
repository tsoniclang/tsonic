import { fieldStorage } from "../types/struct.js";
import { location } from "./places.js";
import { fieldAt } from "../../layout/class.js";
import { unionRead } from "../values/union.js";
import { type Expression } from "../../tree/expression.js";
import { writeInto } from "./expression.js";
import { kindList } from "@types/domains/domains";
import type { BindingRef } from "@core/bodies/structure";
import { MoveValue, type Support } from "@program/targets/control/events";
import { enumerate } from "../values/array.js";
import { rowAt, rowCount, type List } from "@platform/list";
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
            ? frame.add(new FieldAccess(targetValue, owner.keyword, item.position))
            : owner.inlineStorage.isEmpty() && owner.listForm.isEmpty()
              ? frame.add(new Syntax(["", `.Element(${item.position}U)`], [targetValue]))
              : frame.add(new Syntax(["", `${access}[${item.position}]`], [targetValue]));
        frame.emit(new Assign(target, value, "="));
    }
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
    applyChanges(frame, source, eventAt(source.body, item.install).changes);
}

export function installGroup(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    receiver: BindingRef,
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
    const value = writeUse(frame, source, item.value);
    const storage = fieldStorage(source.layout, field);
    if (storage.keyword === "global::Tsonic.Runtime.UnionLoan") {
        return unionRead(frame, source, item.value, value);
    }
    if (!storage.address || frame.routine.expressionTypes[value].address) {
        return value;
    }
    const outer = frame.type;
    const row: borrow<Expression> = frame.routine.expressions[value];
    frame.type = storage;
    if (is<Reference>(row) && !row.constant) {
        const backing = frame.routine.variables[row.slot].backing;
        if (!backing.isEmpty()) {
            const loan = frame.add(new Syntax([backing], []));
            frame.type = outer;
            return loan;
        }
    }
    const support: borrow<List<Support>> = item.value.support;
    let selected = value;
    if (rowCount(support) === 1 && rowAt(support, 0).reborrow) {
        selected = location(frame, source, rowAt(support, 0).backing);
    }
    const result = frame.add(new Syntax(["global::Tsonic.Runtime.Loan.Of(() => ref ", ")"], [selected]));
    frame.type = outer;
    return result;
}
