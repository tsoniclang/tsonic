import type { Source } from "../frame/source.js";
import { Error } from "@platform/core";
import { array } from "../values/array.js";
import { IdList } from "@base/identity/list";
import { type uint32 } from "@platform/core";
import { kindArray, kindList } from "@types/domains/domains";
import { Initializer as Named, ObjectValue, Vector, type Expression } from "../../tree/expression.js";
import { Declare, Hold, Grow, PushItem } from "../../tree/statement.js";
import { Parameter } from "../../tree/type.js";
import { Forms, contentType } from "../types/typing.js";
import { fieldPath } from "../../layout/packed.js";
import { identity } from "../../layout/class.js";
import { applyChanges } from "../cleanup/ends.js";
import { eventAt } from "../frame/events.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { BindingRef } from "@core/bodies/structure";
import type { AppendRange, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function completeReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): ExpressionId {
    const type = page.body.binding(receiver).type;
    const kind = page.program.types.kind(type);
    if (kind.same(kindList)) {
        return frame.local(receiver);
    }
    if (kind.same(kindArray)) {
        let elements = new IdList<Expression>();
        const length = page.program.types.size(page.program.types.extent(type));
        if (length === null) {
            throw new Error("Missing closed Rust array length");
        }
        for (let i: uint32 = 0; i < length; i += 1) {
            const part = frame.part(receiver, i);
            elements.append(frame.tree.read(part));
        }
        return array(frame, page, type, elements);
    }
    const fields = page.program.fieldsOf(type);
    let initializers = new IdList<Named>();
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const part = frame.part(receiver, i);
            const value = frame.tree.read(part);
            const name = fieldPath(page.program, page.layout.fields, type, i);
            initializers.append(frame.tree.initializers.add(new Named(name, value)));
        }
    }
    const values = frame.tree.initializers.run(initializers);
    return frame.expression(new ObjectValue(page.layout.structs.path(type), values, identity(page.program, type)));
}
export function installField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    const type = page.body.binding(receiver).type;
    if (page.program.types.kind(type).same(kindList)) {
        const target = frame.local(receiver);
        frame.statement(new PushItem(target, value));
    } else {
        const fieldName = frame.part(receiver, field.position);
        frame.statement(new Hold(fieldName, value));
    }
    applyChanges(frame, eventAt(page.body, field.install).changes);
}

export function appendRange(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    const at = eventAt(page.body, range.install);
    const target = frame.local(receiver);
    frame.statement(new Grow(target, value, !range.source.mode.owned()));
    applyChanges(frame, at.changes);
}

export function installGroup(frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
    const name = frame.name(group.binding);
    frame.statement(new Hold(name, value));
}

export function declareReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    const owner = page.body.binding(receiver).type;
    const fields = page.program.fieldsOf(owner);
    if (fields === null) {
        return;
    }
    const forms = new Forms(page.program, page.layout);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = page.program.field(page.program.at(fields, i));
        const type = contentType(frame.tree, forms, field.type, field.content, false);
        if (type === null) {
            throw new Error("Missing Rust constructor field type");
        }
        const slot = frame.part(receiver, i);
        frame.statement(new Declare(new Parameter(slot, type)));
    }
}
