import { projectField } from "./projection.js";
import { declaredAt } from "./declared.js";
import { heldPart } from "./growth.js";
import { valueType } from "../types/typing.js";
import { Take } from "../../tree/expression.js";
import type { Id } from "@base/identity/id";
import type { Type } from "../../tree/type.js";
import { IdList } from "@base/identity/list";
import { type AppendRange, type Construct, type FieldGroup, Initializer } from "@core/bodies/expressions";
import type { BindingRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { uint32, mut } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { MoveValue } from "@program/targets/control/events";
import type { Use } from "@program/targets/control/events";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { viewed } from "../adapters/view.js";
import { complete } from "../cleanup/entries.js";
import { save, deliveredType, settle, readInput } from "./places.js";
import { integer, method1, temporaryName, reference } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { heldOf, holding, initialized } from "../frame/held.js";
import type { Reading } from "../frame/source.js";
import { movedOut, onward } from "../slots/moved.js";
import { leaveParts, ownedParts } from "../slots/parts.js";
import { fieldInput } from "../values/packed.js";
import { grant } from "./origins.js";
import { intrinsicRead } from "../../tree/intrinsic.js";
import { InputType, typedInput } from "../values/union.js";
import { fieldAt } from "../../layout/class.js";
import { runtimeAppendarray, runtimeAppendlist, runtimeAppendcopied } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { Assign, Evaluate } from "../../tree/statement.js";

export function installField(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    const type = reading.body.binding(receiver).type;
    const base = frame.local(receiver);
    const source = deliveredType(reading, field.value);
    const element = frame.link.program.types.argument(type, 0);
    const item = typedInput(frame, source, new InputType(element, null), true, value);
    if (frame.link.program.types.kind(type).same(kindList)) {
        const added = method1(frame.link.tree, base, "append", item);
        frame.statement(new Evaluate(added, true));
    } else {
        const target = projectField(frame, type, field.position, base);
        frame.statement(new Assign(target, item));
    }
}

// The call that appends the elements of a spread.
export function rangeCall(
    reading: Reading,
    frame: mut<Frame>,
    base: ExpressionId,
    range: AppendRange<Use>,
    value: ExpressionId,
): ExpressionId {
    const type = reading.body.expression(range.source.expression).type;
    if (is<MoveValue>(range.source.access)) {
        if (reading.program.types.kind(type).same(kindArray)) {
            const room = integer(frame.link.tree, range.remaining);
            return runtimeCall3(frame.link, runtimeAppendarray, base, room, value);
        }
        return runtimeCall2(frame.link, runtimeAppendlist, base, value);
    }
    const view = viewed(frame.link, type, value);
    return range.whole
        ? method1(frame.link.tree, base, "extend", view)
        : runtimeCall2(frame.link, runtimeAppendcopied, base, view);
}

export function appendRange(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    const base = frame.local(receiver);
    const appended = rangeCall(reading, frame, base, range, value);
    frame.statement(new Evaluate(appended, true));
    complete(reading, frame, range.install);
}

export function installGroup(reading: Reading, frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
    const saved = group.source.save;
    const source =
        saved !== null && saved.position === group.binding.position
            ? frame.local(saved)
            : save(reading, frame, group.binding, value);
    if (rowCount(group.parts) === 0) {
        return;
    }
    const whole = reading.body.binding(group.binding);
    if (whole.mode.owned()) {
        const values = ownedParts(frame, whole.type, source);
        for (let i: uint32 = 0; i < rowCount(group.parts); i += 1) {
            settle(reading, frame, rowAt(group.parts, i), values.at(i));
        }
        leaveParts(frame, whole.type, source);
        return;
    }
    for (let i: uint32 = 0; i < rowCount(group.parts); i += 1) {
        const place = projectField(frame, whole.type, i, source);
        settle(reading, frame, rowAt(group.parts, i), place);
    }
}

// A handwritten parameter name may be hidden by a module binding. A field name cannot be.
function reordered(frame: Frame, type: TypeId, node: Construct<Use>): boolean {
    if (frame.link.names.constructors.whole(type) === null) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part) || part.position !== i) {
            return true;
        }
    }
    return false;
}

export class RecordInputs {
    readonly type: TypeId;
    readonly reordered: boolean;
    readonly read: Id<Type> | null;

    constructor(frame: Frame, type: TypeId, node: Construct<Use>, read: Id<Type> | null) {
        this.type = type;
        this.reordered = reordered(frame, type, node);
        this.read = read;
    }

    add(
        reading: Reading,
        frame: mut<Frame>,
        field: Initializer<Use>,
        value: ExpressionId,
        fields: mut<IdList<Expression>>,
    ): void {
        const row = frame.link.layout.fields.at(this.type, field.position);
        const declared = declaredAt(frame, field.value.expression);
        const held = heldOf(frame.link, declared, row.type, row.content);
        const operand = row.content.read() ? readInput(reading, frame, field.value, value) : value;
        const origin = this.read ?? frame.link.plain(intrinsicRead);
        const given =
            (held.parameter === null && this.read === null) || !row.content.read()
                ? holding(frame.link, operand, held)
                : grant(frame.link, origin, operand, held);
        if (!this.reordered) {
            fields.append(fieldInput(frame.link, this.type, field.position, given));
            return;
        }
        const saved = frame.temporary(given, false);
        const input = row.content.owned() ? movedOut(frame.link, row.type, saved) : saved;
        // Each position is initialized exactly once before the completed object is used.
        while (fields.count() <= field.position) {
            fields.append(input);
        }
        fields.replace(field.position, input);
    }
}

export function listOperand(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    if (use.save !== null || frame.link.tree.form(value).literal) {
        return value;
    }
    const source = deliveredType(reading, use);
    const item = heldPart(frame, value);
    return onward(frame.link, source, item);
}

export function arrayOperand(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    element: TypeId,
    value: ExpressionId,
): ExpressionId {
    const source = deliveredType(reading, use);
    const item = typedInput(frame, source, new InputType(element, null), true, value);
    const row = frame.link.tree.expressions.at(item);
    if (is<Take>(row) && temporaryName(frame.link.tree, row.place)) {
        return item;
    }
    const expression = reading.body.expression(use.expression);
    const name = frame.proposed(expression.names);
    const form = valueType(frame.link, element);
    const declared = initialized(frame.link, name, form, item, false);
    frame.statement(declared);
    const place = reference(frame.link.tree, name);
    return movedOut(frame.link, element, place);
}

export function installLeading(
    reading: Reading,
    frame: mut<Frame>,
    node: Construct<Use>,
    items: IdList<Expression>,
): void {
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part)) {
            throw new Error("A leading list element must be an initializer");
        }
        installField(reading, frame, node.receiver, part, items.at(i));
    }
}
