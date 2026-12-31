import { IdList } from "@base/identity/list";
import type {
    AppendRange,
    Call,
    ConstructionPart,
    ExpressionKind,
    FieldGroup,
    Initializer,
} from "@core/bodies/expressions";
import type { BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import { MoveValue } from "@program/targets/control/events";
import type { Suspension, Use } from "@program/targets/control/events";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { viewed } from "../adapters/view.js";
import { complete } from "../cleanup/entries.js";
import { save, projectField, deliveredType, settle } from "./places.js";
import { integer, method1 } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { heldAs, holding } from "../frame/held.js";
import type { Reading } from "../frame/source.js";
import { leaveParts, ownedParts } from "../slots/parts.js";
import { fieldInput } from "../values/packed.js";
import { typedInput } from "../values/union.js";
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
    const item = typedInput(frame, source, element, true, value);
    if (frame.link.program.types.kind(type).same(kindList)) {
        const added = method1(frame.link.tree, base, "append", item);
        frame.statement(new Evaluate(added, true));
    } else {
        const target = projectField(frame, type, field.position, base);
        frame.statement(new Assign(target, item));
    }
    complete(reading, frame, field.install);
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

export function recordField(
    frame: mut<Frame>,
    type: TypeId,
    field: Initializer<Use>,
    value: ExpressionId,
    fields: mut<IdList<Expression>>,
): void {
    const row = fieldAt(frame.link.program, type, field.position);
    const held = heldAs(frame.link, row.type, row.content);
    const given = holding(frame.link, value, held);
    fields.append(fieldInput(frame.link, type, field.position, given));
}

export function firstFails(reading: Reading, frame: Frame, type: TypeId, part: ConstructionPart<Use>): boolean {
    if (!is<Initializer<Use>>(part) || !frame.link.layout.releasing.requiresPlan(type)) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        part.value.expression,
    ).kind;
    return is<Call<Use, Invocation>>(kind) && kind.target.fails;
}
