import { deliverUnion } from "../values/union.js";
import { proceed } from "../statements/exits.js";
import type { Source } from "../frame/source.js";
import { ConstructorBody } from "@program/targets/control/bodies";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { array } from "../values/array.js";
import { IdList } from "@base/identity/list";
import { kindArray, kindList } from "@types/domains/domains";
import { rowAt, rowCount } from "@platform/list";
import { type Expression, Field, Initializer as Named, ObjectValue, Part, Variable } from "../../tree/expression.js";
import { Assign, Declare, Grow, Hold, PushItem } from "../../tree/statement.js";
import { Parameter } from "../../tree/type.js";
import { Forms, contentType } from "../types/typing.js";
import { fieldPath } from "../../layout/packed.js";
import { identity } from "../../layout/class.js";
import { eventAt } from "../frame/events.js";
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
            const value = frame.tree.receiverUse(part, true, false);
            const name = fieldPath(page.program, page.layout.fields, type, i);
            initializers.append(frame.tree.initializers.add(new Named(name, value)));
        }
    }
    const values = frame.tree.initializers.run(initializers);
    const path = page.layout.structs.path(type);
    frame.tree.usage.name(path);
    return frame.expression(new ObjectValue(path, values, identity(page.program, type)));
}
export function assembleReceiver(frame: mut<Frame>, page: Source, conditional: boolean): void {
    const form = page.body.form;
    if (!is<ConstructorBody>(form)) {
        throw new Error("Receiver completion outside a constructor");
    }
    const target = frame.name(form.receiver);
    if (conditional) {
        frame.tree.markMixed(target);
        const fields = page.program.fieldsOf(page.body.binding(form.receiver).type);
        if (fields !== null) {
            for (let i: uint32 = 0; i < fields.count; i += 1) {
                const part = frame.part(form.receiver, i);
                frame.tree.markMixed(part);
            }
        }
    }
    const value = completeReceiver(frame, page, form.receiver);
    let assignment = new Assign(target, value);
    assignment.assembly = true;
    frame.statement(assignment);
    frame.assembled = true;
}

export function receiverField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    index: uint32,
    write: boolean,
): ExpressionId {
    const name = fieldPath(page.program, page.layout.fields, page.body.binding(receiver).type, index);
    const owner = frame.name(receiver);
    const part = frame.part(receiver, index);
    const whole = frame.assembled;
    return frame.expression(new Part(owner, part, name, write, whole));
}

export function installField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    const type = page.body.binding(receiver).type;
    const kind = page.program.types.kind(type);
    const fields = page.program.fieldsOf(type);
    let delivered = value;
    if (kind.same(kindList) || kind.same(kindArray)) {
        const element = page.program.types.argument(type, 0);
        delivered = deliverUnion(frame, page, field.value, value, element);
    } else if (fields !== null) {
        const member = page.program.field(page.program.at(fields, field.position));
        delivered = deliverUnion(frame, page, field.value, value, member.type);
    }
    const saved = field.value.save;
    const actual = frame.tree.expressions.at(delivered);
    const form = page.body.form;
    if (kind.same(kindList)) {
        const target = frame.local(receiver);
        frame.statement(new PushItem(target, delivered));
    } else if (
        saved !== null &&
        is<Variable>(actual) &&
        actual.name.same(frame.name(saved)) &&
        rowAt(frame.storage, saved.position).explicitEnd &&
        !(is<ConstructorBody>(form) && form.receiver.position === receiver.position)
    ) {
        // Until the object is complete, a failure ends the saved owner itself. The part is that owner.
        const part = frame.part(receiver, field.position);
        frame.tree.substitute(part, delivered);
    } else {
        const fieldName = frame.part(receiver, field.position);
        frame.statement(new Hold(fieldName, delivered));
    }
    proceed(frame, page, field.install);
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
    proceed(frame, page, at.point);
}

// The use of such a field takes the part out of the source itself.
function savedByField(group: FieldGroup<Use>, part: BindingRef): boolean {
    for (let i: uint32 = 0; i < rowCount(group.fields); i += 1) {
        const saved = rowAt(group.fields, i).value.save;
        if (saved !== null && saved.position === part.position) {
            return true;
        }
    }
    return false;
}

export function installGroup(frame: mut<Frame>, page: Source, group: FieldGroup<Use>, value: ExpressionId): void {
    const name = frame.name(group.binding);
    frame.statement(new Hold(name, value));
    const type = page.body.binding(group.binding).type;
    for (let i: uint32 = 0; i < rowCount(group.parts); i += 1) {
        if (savedByField(group, rowAt(group.parts, i))) {
            continue;
        }
        const path = fieldPath(page.program, page.layout.fields, type, i);
        const source = frame.local(group.binding);
        const part = frame.expression(new Field(source, path));
        const home = frame.name(rowAt(group.parts, i));
        frame.statement(new Hold(home, part));
    }
}

export function declareReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    const name = frame.name(receiver);
    const whole = frame.type(page, receiver);
    frame.statement(new Declare(new Parameter(name, whole)));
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
