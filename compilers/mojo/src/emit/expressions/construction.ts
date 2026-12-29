import { rowCount, rowAt } from "@platform/list";
import { type uint32, is, type mut } from "@platform/core";
import { movedOut } from "../slots/moved.js";
import { unionInput } from "../values/union.js";
import { kindArray, kindList } from "@types/domains/domains";
import { MoveValue, type Use } from "@program/targets/control/events";
import { runtimeAppendarray, runtimeAppendlist, runtimeAppendcopied } from "../../runtime/catalog.js";
import { integer, method1, type ExpressionId } from "../frame/expression.js";
import { runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { viewed } from "../adapters/view.js";
import type { Reading } from "../frame/source.js";
import { Assign, Evaluate } from "../../tree/statement.js";
import { complete } from "../statements/exits.js";
import { save, projectField } from "./places.js";
import type { Frame } from "../frame/frame.js";
import type { BindingRef } from "@core/bodies/structure";
import type { AppendRange, FieldGroup, Initializer } from "@core/bodies/expressions";

export function installField(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    const type = reading.body.binding(receiver).type;
    const base = frame.local(receiver);
    const source = reading.body.expression(field.value.expression).type;
    const element = frame.link.program.types.argument(type, 0);
    const item = unionInput(frame, source, element, true, value);
    if (frame.link.program.types.kind(type).same(kindList)) {
        const added = method1(frame.link.tree, base, "append", item);
        frame.statement(new Evaluate(added, true));
    } else {
        const target = projectField(frame, type, field.position, base);
        frame.statement(new Assign(target, item));
    }
    complete(reading, frame, field.install);
}

export function appendRange(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    const base = frame.local(receiver);
    const type = reading.body.expression(range.source.expression).type;
    let appended: ExpressionId;
    if (is<MoveValue>(range.source.access)) {
        if (reading.program.types.kind(type).same(kindArray)) {
            const room = integer(frame.link.tree, range.remaining);
            appended = runtimeCall3(frame.link, runtimeAppendarray, base, room, value);
        } else {
            appended = runtimeCall2(frame.link, runtimeAppendlist, base, value);
        }
    } else if (range.whole) {
        const view = viewed(frame.link, type, value);
        appended = method1(frame.link.tree, base, "extend", view);
    } else {
        const view = viewed(frame.link, type, value);
        appended = runtimeCall2(frame.link, runtimeAppendcopied, base, view);
    }
    frame.statement(new Evaluate(appended, true));
    complete(reading, frame, range.install);
}

export function installGroup(reading: Reading, frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
    const saved = group.source.save;
    const source =
        saved !== null && saved.position === group.binding.position
            ? frame.local(saved)
            : save(reading, frame, group.binding, value);
    const type = reading.body.binding(group.binding).type;
    for (let i: uint32 = 0; i < rowCount(group.parts); i += 1) {
        const binding = rowAt(group.parts, i);
        const place = projectField(frame, type, i, source);
        const part = reading.body.binding(binding);
        const item = part.mode.owned() ? movedOut(frame.link, part.type, place) : place;
        save(reading, frame, binding, item);
    }
}
