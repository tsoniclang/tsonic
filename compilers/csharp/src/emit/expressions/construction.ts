import { AppendRange, type Construct, FieldGroup, type Fill, Initializer, Projection } from "@core/bodies/expressions";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { type PublishedExpression, signalCompleted } from "@program/targets/control/bodies";
import { Arrive } from "@program/targets/control/cleanup";
import { MoveValue, type Outcome, Path, type Use } from "@program/targets/control/events";
import { kindList } from "@types/domains/domains";
import { type Expression, Reference, Syntax } from "../../tree/expression.js";
import { Assign, Declare, Evaluate } from "../../tree/statement.js";
import { completeAt, completedAt } from "../cleanup/entries.js";
import { eventAt, nativeAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { declaredContent, fieldSlot, fieldType, writtenOf } from "../types/declared.js";
import { beginAggregate, enumerate } from "../values/array.js";
import { zeroArray } from "../values/constant.js";
import { Conversion } from "../values/optional.js";
import { fieldOf } from "../values/place.js";
import { deliverValue } from "../values/union.js";
import { observe } from "./places.js";

export function installField(
    frame: mut<Frame>,
    source: Source,
    item: Initializer<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
    const slot = frame.homes.local(receiver);
    const outer = frame.type;
    const owner = frame.routine.variables[slot].type;
    const type = source.body.binding(receiver).type;
    frame.type = owner;
    const targetValue = frame.add(new Reference(slot));
    const list = source.program.types.kind(type).same(kindList);
    if (list && owner.listForm !== "array") {
        const append = frame.add(new Syntax(["", ".Add(", ")"], [targetValue, value]));
        frame.emit(new Evaluate(append));
    } else {
        const access = owner.inlineStorage.isEmpty() ? "" : ".Part()";
        frame.type = owner.block
            ? frame.routine.expressionTypes[value]
            : fieldSlot(source.layout.shapes, frame.scopes, writtenOf(owner, type), item.position);
        const target = !owner.block
            ? fieldOf(frame, targetValue, item.position)
            : owner.inlineStorage.isEmpty() && owner.listForm.isEmpty()
              ? frame.add(new Syntax(["", `.Element(${item.position}U)`], [targetValue]))
              : frame.add(new Syntax(["", `${access}[${item.position}]`], [targetValue]));
        frame.emit(new Assign(target, value, "="));
    }
    frame.type = outer;
    completeAt(frame, source, item.install);
}

export function appendRange(
    frame: mut<Frame>,
    source: Source,
    item: AppendRange<Use>,
    value: uint32,
    store: uint32,
): void {
    const receiver = frame.add(new Reference(store));
    const target = frame.routine.variables[store].type;
    const input = frame.routine.expressionTypes[value];
    const ownedInput = is<MoveValue>(item.source.access) && input.block && input.listForm.isEmpty();
    const method = ownedInput ? "AppendOwned" : "Append";
    const values = ownedInput || !item.whole ? value : enumerate(frame, value);
    const call =
        target.listForm === "list"
            ? frame.add(new Syntax([`ListOps.${method}(`, `, ${item.remaining}U, `, ")"], [receiver, values]))
            : frame.add(new Syntax(["", `.${method}(${item.remaining}U, `, ")"], [receiver, values]));
    frame.emit(new Evaluate(call));
    completeAt(frame, source, item.install);
}

export function stageGroup(frame: mut<Frame>, group: FieldGroup<Use>, value: uint32): void {
    const binding = frame.homes.local(group.binding);
    const current: borrow<Expression> = frame.routine.expressions[value];
    if (!is<Reference>(current) || current.constant || current.slot !== binding) {
        frame.emit(new Declare(binding, value, false));
    }
    if (rowCount(group.parts) !== 0) {
        const outer = frame.type;
        frame.type = frame.routine.variables[binding].type;
        const owner = frame.add(new Reference(binding));
        for (let i: uint32 = 0; i < rowCount(group.parts); i += 1) {
            const part = frame.homes.local(rowAt(group.parts, i));
            frame.type = frame.routine.variables[part].type;
            const field = fieldOf(frame, owner, i);
            frame.emit(new Declare(part, field, false));
        }
        frame.type = outer;
    }
}

export function groupValue(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    item: Initializer<Use>,
    receiver: BindingRef,
): uint32 | null {
    const use: borrow<Use> = item.value;
    const saved = use.save;
    let unpacked = false;
    for (let k: uint32 = 0; saved !== null && k < rowCount(group.parts); k += 1) {
        if (rowAt(group.parts, k).position === saved.position) {
            unpacked = true;
            break;
        }
    }
    let expression: uint32;
    if (unpacked && saved !== null) {
        const slot = frame.homes.local(saved);
        const outer = frame.type;
        frame.type = frame.routine.variables[slot].type;
        const part = frame.add(new Reference(slot));
        const entry = source.body.expression(use.expression);
        const node: borrow<PublishedExpression> = entry.kind;
        if (is<Projection<Use>>(node)) {
            completeAt(frame, source, node.base.handoff);
        }
        expression = observe(frame, source, use, part);
        completeAt(frame, source, use.observe);
        const owner = source.body.binding(receiver).type;
        const own = source.body.binding(saved).type;
        if (declaredContent(source.layout.shapes, owner, item.position).owned()) {
            const home = frame.routine.variables[frame.homes.local(receiver)].type;
            const wanted = fieldSlot(source.layout.shapes, frame.scopes, writtenOf(home, owner), item.position);
            expression = deliverValue(
                frame,
                source,
                new Conversion(own, fieldType(source.layout.shapes, owner, item.position, own)),
                expression,
                wanted,
            );
        }
        frame.type = outer;
        return expression;
    }
    return null;
}

export function jointLiteral(frame: Frame, source: Source, node: Construct<Use>): boolean {
    if (!frame.type.plainCollection() || frame.type.inlineStorage.isEmpty() || rowCount(node.parts) === 0) {
        return false;
    }
    const type = source.body.binding(node.receiver).type;
    const extent = source.program.types.size(source.program.types.extent(type));
    if (
        extent === null ||
        extent !== rowCount(node.parts) ||
        source.layout.shapes.table.routines.definition(source.body.number).end(node.receiver).needed
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part) || part.position !== i || part.value.save !== null) {
            return false;
        }
        const event = eventAt(source.body, part.install);
        if (!event.reachable || event.check !== null) {
            return false;
        }
        const groups = source.cleanup.nativeGroups(event);
        for (let j: uint32 = 0; j < rowCount(groups); j += 1) {
            const row = event.at(rowAt(groups, j).representative);
            const done: borrow<Outcome | null> = row.completed;
            if (
                row.replacement !== null ||
                (is<Path>(done) && !is<Arrive>(source.cleanup.first(done.transfer.entry)))
            ) {
                return false;
            }
        }
    }
    return true;
}

export function startLiteral(frame: mut<Frame>, source: Source, node: Construct<Use>, values: uint32[]): void {
    const empty = beginAggregate(frame, source, node);
    frame.emit(new Declare(frame.homes.local(node.receiver), empty, false));
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part)) {
            throw new Error("Non-element in a dense C# literal");
        }
        installField(frame, source, part, node.receiver, values[i]);
    }
}

export function needsReceiver(frame: Frame, source: Source, node: Construct<Use>): boolean {
    const binding = source.body.binding(node.receiver);
    if (
        frame.type.indirect ||
        (binding.storage.partial &&
            source.layout.shapes.table.routines.definition(source.body.number).end(node.receiver).needed)
    ) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldGroup<Use>>(part)) {
            return true;
        }
        const at = eventAt(source.body, part.install);
        if (
            !at.reachable ||
            at.check !== null ||
            completedAt(source, part.install) ||
            (is<AppendRange<Use>>(part) && frame.type.listForm.isEmpty())
        ) {
            return true;
        }
    }
    return false;
}

export function writeFill(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Fill): uint32 {
    const type = source.body.expression(id).type;
    if (frame.type.fixedRows) {
        const before = `default(${frame.type.itemRelease}).Zero(`;
        const size = source.program.types.size(source.program.types.extent(type));
        if (size === null) {
            throw new Error("Zero fill of a list whose length is a parameter");
        }
        return frame.add(new Syntax([`${before}${size}U)`], []));
    }
    const result = zeroArray(source.layout.shapes, type);
    if (result === null) {
        throw new Error("Zero fill requires a closed array");
    }
    return frame.add(move(result));
}

// A literal that holds all parts completes each of them.
export function completeParts(frame: mut<Frame>, source: Source, node: Construct<Use>): void {
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<Initializer<Use>>(part)) {
            nativeAt(frame, source, eventAt(source.body, part.install), signalCompleted);
        }
    }
}
