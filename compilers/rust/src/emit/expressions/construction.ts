import { array } from "../values/array.js";
import { IdList } from "@base/identity/list";
import { type uint32 } from "@platform/core";
import { kindArray, kindList } from "@types/domains/domains";
import { Initializer as Named, ObjectValue, Vector, type Expression } from "../../tree/expression.js";
import { Hold, Grow, PushItem } from "../../tree/statement.js";
import { fieldPath } from "../../layout/packed.js";
import { identity } from "../../layout/class.js";
import { applyChanges } from "../cleanup/ends.js";
import { eventAt } from "../frame/events.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { BindingRef } from "@core/bodies/structure";
import type { AppendRange, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function completeReceiver(frame: mut<Frame>, receiver: BindingRef): ExpressionId {
    const type = frame.body.binding(receiver).type;
    const kind = frame.link.program.types.kind(type);
    if (kind.same(kindList)) return frame.local(receiver);
    if (kind.same(kindArray)) {
        let elements = new IdList<Expression>();
        const length = frame.link.program.types.size(frame.link.program.types.extent(type));
        for (let i: uint32 = 0; i < length; i += 1) {
            const part = frame.part(receiver, i);
            elements.append(frame.link.tree.read(part));
        }
        return array(frame, type, elements);
    }
    const fields = frame.link.program.fieldsOf(type);
    let initializers = new IdList<Named>();
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const part = frame.part(receiver, i);
            const value = frame.link.tree.read(part);
            const name = fieldPath(frame.link.program, frame.link.layout.fields, type, i);
            initializers.append(frame.link.tree.initializers.add(new Named(name, value)));
        }
    }
    const values = frame.link.tree.initializers.run(initializers);
    return frame.expression(
        new ObjectValue(frame.link.layout.structs.path(type), values, identity(frame.link.program, type)),
    );
}
export function installField(
    frame: mut<Frame>,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    const type = frame.body.binding(receiver).type;
    if (frame.link.program.types.kind(type).same(kindList)) {
        const target = frame.local(receiver);
        frame.statement(new PushItem(target, value));
    } else {
        const fieldName = frame.part(receiver, field.position);
        frame.statement(new Hold(fieldName, value));
    }
    applyChanges(frame, eventAt(frame.body, field.install).changes);
}

export function appendRange(
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    const at = eventAt(frame.body, range.install);
    const target = frame.local(receiver);
    frame.statement(new Grow(target, value, !range.source.mode.owned()));
    applyChanges(frame, at.changes);
}

export function installGroup(frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
    const name = frame.name(group.binding);
    frame.statement(new Hold(name, value));
}
