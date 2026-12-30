import { convertUnion, deliverUnion } from "../values/union.js";
import { ArmSource } from "../values/arm.js";
import { proceed } from "../statements/exits.js";
import type { Source } from "../frame/source.js";
import { ConstructorBody, type Invocation } from "@program/targets/control/bodies";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { coercedItem } from "./places.js";
import { array } from "../values/array.js";
import { IdList } from "@base/identity/list";
import { kindArray, kindList, kindNever, kindUnion } from "@types/domains/domains";
import { rowAt, rowCount } from "@platform/list";
import { type Expression, Field, Initializer as Named, ObjectValue, Variable } from "../../tree/expression.js";
import { Assign, Declare, Grow, Hold, PushItem, ReserveList } from "../../tree/statement.js";
import { Parameter } from "../../tree/type.js";
import { Forms, contentType, valueType } from "../types/typing.js";
import { fieldPath } from "../../layout/packed.js";
import { identity } from "../../layout/class.js";
import { eventAt } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { BindingRef } from "@core/bodies/structure";
import type {
    AppendRange,
    FieldGroup,
    Initializer,
    Construct,
    ConstructionPart,
    ExpressionKind,
} from "@core/bodies/expressions";
import type { Suspension, Use } from "@program/targets/control/events";
import { Field as Member, Initializer as FieldInput, Projection } from "@core/bodies/expressions";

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

// An item of a list literal waits in a name until all items are there.
export function heldItem(frame: mut<Frame>, page: Source, element: TypeId, value: ExpressionId): ExpressionId {
    const name = frame.fresh();
    let item = new Hold(name, value);
    if (coercedItem(page, element)) {
        item.annotation = valueType(frame.tree, new Forms(page.program, page.layout), element);
    }
    frame.statement(item);
    return frame.tree.read(name);
}

// The value is the binding itself that keeps this use.
export function savedOwner(frame: Frame, use: Use, value: ExpressionId): boolean {
    const saved = use.save;
    const actual = frame.tree.expressionAt(value);
    return saved !== null && is<Variable>(actual) && actual.name.same(frame.name(saved));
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
    const form = page.body.form;
    if (kind.same(kindList)) {
        const target = frame.local(receiver);
        frame.statement(new PushItem(target, delivered));
    } else if (
        saved !== null &&
        savedOwner(frame, field.value, delivered) &&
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

// The leading range gives the list its capacity. The items before it are saved values. Returns the source of the range.
export function openList(
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
    items: IdList<Expression>,
): ExpressionId {
    let source = value;
    if (!(range.whole && range.source.place !== null) && !is<Variable>(frame.tree.expressionAt(value))) {
        const saved = frame.fresh();
        frame.statement(new Hold(saved, value));
        source = frame.tree.read(saved);
    }
    const name = frame.name(receiver);
    frame.statement(new ReserveList(name, source, items.count() + range.remaining));
    const target = frame.local(receiver);
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        frame.statement(new PushItem(target, items.at(i)));
    }
    return source;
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

// The expression of a taken field has the type of the destination. The native value still has the type of the source field.
export function spreadField(
    frame: mut<Frame>,
    page: Source,
    field: Initializer<Use>,
    value: ExpressionId,
): ExpressionId {
    const source = page.body.expression(field.value.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
    if (!is<Projection<Use>>(kind) || !is<Member>(kind.part)) {
        return value;
    }
    const fields = page.program.fieldsOf(page.body.expression(kind.base.expression).type);
    if (fields === null) {
        return value;
    }
    const given = page.program.field(page.program.at(fields, kind.part.position)).type;
    if (given.same(source.type) || !page.program.types.kind(source.type).same(kindUnion)) {
        return value;
    }
    return convertUnion(frame, page, new ArmSource(given, value, false, false), source.type, false);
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
        frame.statement(new Declare(new Parameter(slot, type)));
    }
}

export function arrives(page: Source, use: Use): boolean {
    const source = page.body.expression(use.expression);
    return source.reachable && !page.program.types.kind(source.type).same(kindNever);
}

function builds(page: Source, part: ConstructionPart<Use>): boolean {
    if (is<FieldInput<Use>>(part)) {
        return arrives(page, part.value);
    }
    return is<AppendRange<Use>>(part) ? arrives(page, part.source) : arrives(page, part.source);
}

// Whether every part of the construction arrives.
export function buildsAll(page: Source, node: Construct<Use>): boolean {
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        if (!builds(page, rowAt(node.parts, i))) {
            return false;
        }
    }
    return true;
}
