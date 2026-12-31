import { fieldStorage } from "../types/generic.js";
import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import { ConstructorBody } from "@program/targets/control/bodies";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Forms, contentType } from "../types/typing.js";
import { array } from "../values/array.js";
import { identity } from "../../layout/class.js";
import { initializer } from "../types/packing.js";
import { type Initializer, ObjectValue } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { Assign, Declare } from "../../tree/statement.js";
import { Parameter } from "../../tree/type.js";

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
    const forms = new Forms(page.program, page.layout);
    let initializers = new IdList<Initializer>();
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const part = frame.part(receiver, i);
            const value = frame.tree.receiverUse(part, true, false);
            const stored = initializer(frame.tree, forms, type, i, value);
            initializers.append(frame.tree.initializers.add(stored));
        }
    }
    const values = frame.tree.initializers.run(initializers);
    const path = page.layout.structs.path(type);
    frame.tree.usage.name(path);
    return frame.expression(new ObjectValue(path, values, identity(page.program, type)));
}

// A class without a field and without an end is its own name in Rust, so a constructor needs no variable for it.
function emptyReceiver(page: Source, type: TypeId): boolean {
    const fields = page.program.fieldsOf(type);
    return (
        fields !== null &&
        fields.count === 0 &&
        !identity(page.program, type) &&
        !page.layout.carriesLoan(type) &&
        !page.layout.releasing.has(type)
    );
}

// The receiver and its separate fields become options: a way reaches this place with only some of them.
export function markReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    const whole = frame.name(receiver);
    frame.tree.markMixed(whole);
    const fields = page.program.fieldsOf(page.body.binding(receiver).type);
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const part = frame.part(receiver, i);
            frame.tree.markMixed(part);
        }
    }
}

export function assembleReceiver(frame: mut<Frame>, page: Source, conditional: boolean): void {
    const form = page.body.form;
    if (!is<ConstructorBody>(form)) {
        throw new Error("Receiver completion outside a constructor");
    }
    const target = frame.name(form.receiver);
    if (emptyReceiver(page, page.body.binding(form.receiver).type)) {
        frame.assembled = true;
        return;
    }
    if (conditional) {
        markReceiver(frame, page, form.receiver);
    }
    const value = completeReceiver(frame, page, form.receiver);
    let assignment = new Assign(target, value);
    assignment.assembly = true;
    frame.statement(assignment);
    frame.assembled = true;
}

export function declareReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    const name = frame.name(receiver);
    const owner = page.body.binding(receiver).type;
    if (emptyReceiver(page, owner)) {
        const whole = completeReceiver(frame, page, receiver);
        frame.tree.substitute(name, whole);
        return;
    }
    const whole = frame.type(page, receiver);
    frame.statement(new Declare(new Parameter(name, whole)));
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
        const storage = fieldStorage(frame.tree, forms, owner, i, type);
        frame.statement(new Declare(new Parameter(slot, storage)));
    }
}
