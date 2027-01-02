import { classSubject } from "@program/targets/parameters/subject";
import { IdList } from "@base/identity/list";
import { TailValue } from "../../tree/expression.js";
import { Initializer as FieldInput } from "@core/bodies/expressions";
import type { AppendRange, FieldGroup, Initializer, Construct, ConstructionPart } from "@core/bodies/expressions";
import type { BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { ConstructorBody } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { kindArray, kindList, kindNever, kindRecord } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { proceed } from "../cleanup/entries.js";
import { coercedItem, placeReference } from "./places.js";
import { eventAt } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Forms, valueType, borrowedScalar } from "../types/typing.js";
import { deliverUnion } from "../values/union.js";
import { fieldPath } from "../../layout/packed.js";
import { Field, FunctionValue, Variable } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { Grow, Hold, PushItem, ReserveList } from "../../tree/statement.js";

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

// A native sequence evaluates its elements in source order. A duty on a part, a loan out of
// an element block or a separate saved operand needs the normal installation path.
export function directSequence(frame: Frame, page: Source, node: Construct<Use>): boolean {
    const element = page.program.types.argument(page.bindingStorage(node.receiver), 0);
    if (
        rowAt(frame.storage, node.receiver.position).explicitEnd ||
        coercedItem(page, element) ||
        page.layout.carriesLoan(element) ||
        page.layout.ends(element)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (
            !is<FieldInput<Use>>(part) ||
            part.position !== i ||
            part.value.save !== null ||
            !arrives(page, part.value)
        ) {
            return false;
        }
    }
    return true;
}

export function sequenceItem(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): ExpressionId {
    const element = page.program.types.argument(page.bindingStorage(receiver), 0);
    const delivered = deliverUnion(frame, page, field.value, value, element);
    proceed(frame, page, field.install);
    const work = frame.end();
    return work.count === 0 ? delivered : frame.expression(new TailValue(work, delivered));
}

export function installField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    const type = page.bindingStorage(receiver);
    const owner = page.body.binding(receiver).type;
    const kind = page.program.types.kind(type);
    const fields = page.program.fieldsOf(type);
    let delivered = value;
    if (kind.same(kindList) || kind.same(kindArray)) {
        const element = page.program.types.argument(owner, 0);
        delivered = deliverUnion(frame, page, field.value, value, element);
    } else if (kind.same(kindRecord)) {
        const destination = page.program.types.argument(owner, field.position);
        delivered = deliverUnion(frame, page, field.value, value, destination);
        if (
            !page.program.types.open(destination) &&
            borrowedScalar(new Forms(page.program, page.layout), type, field.position) &&
            !frame.tree.isReference(delivered)
        ) {
            delivered = placeReference(frame, delivered, false);
        }
    } else if (fields !== null) {
        const member = page.program.field(page.program.at(fields, field.position));
        const declared = member.declared;
        const slot =
            declared === null || !page.program.types.open(owner)
                ? null
                : classSubject(page.program, owner).position(page.program, declared);
        const destination = slot === null ? member.type : page.program.types.argument(owner, slot);
        delivered = deliverUnion(frame, page, field.value, value, destination);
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
        const part = frame.part(page, receiver, field.position);
        frame.tree.substitute(part, delivered);
    } else {
        const fieldName = frame.part(page, receiver, field.position);
        let installed = new Hold(fieldName, delivered);
        const supplied = frame.tree.expressionAt(delivered);
        if (kind.same(kindRecord) && is<FunctionValue>(supplied) && supplied.form.pointer) {
            const signature = page.program.types.argument(type, field.position);
            installed.annotation = valueType(frame.tree, new Forms(page.program, page.layout), signature);
        }
        frame.statement(installed);
    }
    proceed(frame, page, field.install);
}

// The leading range is read twice, for its length and for its items.
export function rangeSource(
    frame: mut<Frame>,
    page: Source,
    range: AppendRange<Use>,
    value: ExpressionId,
): ExpressionId {
    if ((range.whole && page.body.place(range.source) !== null) || is<Variable>(frame.tree.expressionAt(value))) {
        return value;
    }
    const saved = frame.fresh();
    frame.statement(new Hold(saved, value));
    return frame.tree.read(saved);
}

// The leading range gives the list its capacity. The items before it are saved values.
export function openList(
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    source: ExpressionId,
    items: IdList<Expression>,
): void {
    const name = frame.name(receiver);
    frame.statement(new ReserveList(name, source, items.count() + range.remaining));
    const target = frame.local(receiver);
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        frame.statement(new PushItem(target, items.at(i)));
    }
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
    const type = page.bindingStorage(group.binding);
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
