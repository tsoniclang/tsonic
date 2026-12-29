import type { Invocation, Target } from "@program/targets/control/bodies";
import { IdList } from "@base/identity/list";
import {
    type AppendRange,
    Call,
    type ExpressionKind,
    type FieldGroup,
    type Initializer,
} from "@core/bodies/expressions";
import { ExpressionRef, type Point } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { MachineTarget, SliceAction, slicePart } from "@core/operations/machine";
import { type borrow, Error, is, type mut } from "@platform/core";
import { type Suspension, MoveValue, type Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import { ArrayShape, ListShape } from "../../layout/model/shape.js";
import { runtimeAddByte, runtimeAppendAll, runtimeAppendBytes } from "../../runtime/catalog.js";
import { Assign, Element, type Expression } from "../../tree/expression.js";
import { Constant } from "../../tree/statement.js";
import { copierOf } from "../adapters/helper.js";
import { applyChanges } from "../cleanup/ends.js";
import { named } from "../frame/bindings.js";
import { eventAt } from "../frame/events.js";
import { type ExpressionId, integer, invokeMember, member, nothing } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { fieldRow, keyField, type Stored } from "../values/place.js";
import { Whole } from "../values/slice.js";

function owner(source: Source, point: Point): TypeId {
    const node = point.node;
    if (!is<ExpressionRef>(node)) {
        throw new Error("Missing construction owner");
    }
    return source.body.expression(node).type;
}

function set(frame: mut<Frame>, destination: ExpressionId, value: ExpressionId): void {
    const assignment = frame.link.tree.expressions.add(new Assign(destination, value));
    frame.effect(assignment);
}

export function installField(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: Initializer<Use>,
    value: Stored,
): void {
    const type = owner(source, part.install);
    const shape = source.layout.shapes.at(type);
    if (is<ListShape>(shape)) {
        let items = new IdList<Expression>();
        if (shape.packed) {
            items.append(receiver);
            items.append(value.value);
            const push = frame.link.invoke(runtimeAddByte, items);
            frame.effect(push);
        } else {
            items.append(value.value);
            const push = invokeMember(frame.link.tree, receiver, "push", items);
            frame.effect(push);
        }
    } else if (is<ArrayShape>(shape)) {
        const index = integer(frame.link.tree, part.position);
        const destination = frame.link.tree.expressions.add(new Element(receiver, index));
        set(frame, destination, value.value);
    } else {
        const field = fieldRow(source, type, part.position);
        const destination = member(frame.link.tree, receiver, field.name);
        set(frame, destination, value.value);
        const key = value.key;
        if (key !== null) {
            const second = member(frame.link.tree, receiver, keyField(source, type, part.position));
            set(frame, second, key);
        }
    }
    applyChanges(frame, eventAt(source.body, part.install).changes);
}

export function appendRange(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: AppendRange<Use>,
    value: Stored,
): void {
    const shape = source.layout.shapes.at(owner(source, part.install));
    if (!is<ListShape>(shape) && !is<ArrayShape>(shape)) {
        throw new Error("Spread requires a selected collection");
    }
    const packed = is<ListShape>(shape) ? shape.packed : shape.packed;
    const element = is<ListShape>(shape) ? shape.element : shape.element;
    const from = source.body.expression(part.source.expression).type;
    const items = frame.keep(value.value, "items");
    const whole = new Whole(frame, source, from, items);
    let inputs = whole.behind(frame, receiver);
    if (packed) {
        inputs.append(integer(frame.link.tree, part.remaining));
    } else {
        inputs.append(
            is<MoveValue>(part.source.access) ? nothing(frame.link.tree) : copierOf(frame.link, source.layout, element),
        );
    }
    const append = frame.link.invoke(packed ? runtimeAppendBytes : runtimeAppendAll, inputs);
    frame.effect(append);
    applyChanges(frame, eventAt(source.body, part.install).changes);
}

export function installGroup(frame: mut<Frame>, source: Source, group: FieldGroup<Use>, value: Stored): void {
    const binding = named(frame.link, frame.homes.base(group.binding));
    frame.statement(new Constant(binding, value.value));
    const key = frame.homes.key(group.binding);
    if (key !== null && value.key !== null) {
        const keyName = named(frame.link, key);
        frame.statement(new Constant(keyName, value.key));
    }
}

export function denseRange(source: Source, part: AppendRange<Use>): boolean {
    const row = source.body.expression(part.source.expression);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (
        !is<Call<Use, Invocation>>(call) ||
        part.source.save !== null ||
        rowCount(call.inputs) !== 1 ||
        call.receiver !== null ||
        call.callee !== null ||
        call.target.fails ||
        row.kernel !== null
    ) {
        return false;
    }
    const target: borrow<Target> = call.target.target;
    if (!is<MachineTarget>(target)) {
        return false;
    }
    const op = target.operation;
    if (!is<SliceAction>(op) || !op.action.same(slicePart)) {
        return false;
    }
    const input = rowAt(call.inputs, 0);
    const shape = source.layout.shapes.at(source.body.expression(input.expression).type);
    if (!(is<ListShape>(shape) && !shape.packed) && !is<ArrayShape>(shape)) {
        return false;
    }
    if (
        rowCount(eventAt(source.body, call.handoff).changes) !== 0 ||
        rowCount(eventAt(source.body, call.invoke).changes) !== 0 ||
        rowCount(eventAt(source.body, part.source.observe).changes) !== 0
    ) {
        return false;
    }
    return true;
}

export function rangeInput(source: Source, part: AppendRange<Use>): borrow<Use, source> {
    const row = source.body.expression(part.source.expression);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (!is<Call<Use, Invocation>>(call)) {
        throw new Error("Full spread without the selected Part");
    }
    return rowAt(call.inputs, 0);
}
