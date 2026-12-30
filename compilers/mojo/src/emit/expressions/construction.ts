import { rowCount, rowAt } from "@platform/list";
import { type borrow, type uint32, is, type mut, Error, move } from "@platform/core";
import { leaveParts, ownedParts } from "../slots/parts.js";
import { typedInput } from "../values/union.js";
import { kindArray, kindList } from "@types/domains/domains";
import { MoveValue, type Suspension, type Use } from "@program/targets/control/events";
import { runtimeAppendarray, runtimeAppendlist, runtimeAppendcopied, runtimeAppendone } from "../../runtime/catalog.js";
import { integer, list, method1, type ExpressionId, reference } from "../frame/expression.js";
import { runtimeCall2, runtimeCall3, newObject } from "../adapters/apply.js";
import { viewed } from "../adapters/view.js";
import type { Reading } from "../frame/source.js";
import { Binding } from "../../tree/binding.js";
import { Assign, Evaluate, Variable } from "../../tree/statement.js";
import { complete } from "../statements/exits.js";
import { save, projectField, deliveredType, settle, partName } from "./places.js";
import type { Frame } from "../frame/frame.js";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
import type {
    AppendRange,
    Call,
    ConstructionPart,
    ExpressionKind,
    FieldGroup,
    Initializer,
    Construct,
} from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Expression } from "../../tree/expression.js";
import { IdList } from "@base/identity/list";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt } from "../../layout/class.js";
import { fieldInput } from "../values/packed.js";
import { filled } from "../values/array.js";
import { growFrom, writeUse } from "./expression.js";
import { growTarget, grown, growsList, growsNot, heldPart } from "./growth.js";
import { heldAs, holding } from "../frame/frame.js";
import { movedOut, onward } from "../slots/moved.js";
import { valueType } from "../types/typing.js";

function installField(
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
function rangeCall(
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

function appendRange(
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

// The parts behind the spread of the granted list. A spread that is not the last part starts a list of its own.
function extendPlace(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
    way: uint32,
): ExpressionId | null {
    const type = reading.body.expression(id).type;
    const element = reading.program.types.argument(type, 0);
    const first = rowAt(node.parts, 0);
    if (!is<AppendRange<Use>>(first)) {
        throw new Error("The grown list needs its spread");
    }
    growFrom(reading, frame, id, first.source);
    complete(reading, frame, first.install);
    let items = new IdList<Expression>();
    let last: ExpressionId | null = null;
    let collected = false;
    for (let i: uint32 = 1; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const final = i + 1 === rowCount(node.parts);
        if (is<Initializer<Use>>(part)) {
            const value = writeUse(reading, frame, part.value);
            if (value === null) {
                return null;
            }
            if (collected) {
                installField(reading, frame, node.receiver, part, value);
            } else {
                const source = deliveredType(reading, part.value);
                const item = typedInput(frame, source, element, true, value);
                items.append(item);
                complete(reading, frame, part.install);
                if (!final) {
                    const held = heldPart(frame, items.pop());
                    items.append(movedOut(frame.link, element, held));
                }
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = writeUse(reading, frame, part.source);
            if (value === null) {
                return null;
            }
            if (final && !collected) {
                last = value;
                complete(reading, frame, part.install);
            } else {
                if (!collected) {
                    collected = true;
                    const fresh = filled(frame, type);
                    settle(reading, frame, node.receiver, fresh);
                }
                appendRange(reading, frame, node.receiver, part, value);
            }
        }
    }
    complete(reading, frame, node.complete);
    const target = growTarget(frame, way, type);
    let calls = new IdList<Expression>();
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        const item = items.at(i);
        calls.append(runtimeCall2(frame.link, runtimeAppendone, target, item));
    }
    const range = rowAt(node.parts, rowCount(node.parts) - 1);
    if (last !== null && is<AppendRange<Use>>(range)) {
        calls.append(rangeCall(reading, frame, target, range, last));
    }
    if (collected) {
        const list = frame.local(node.receiver);
        const whole = movedOut(frame.link, type, list);
        calls.append(runtimeCall2(frame.link, runtimeAppendlist, target, whole));
    }
    return grown(frame, way, type, target, calls);
}

function installGroup(reading: Reading, frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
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

function recordField(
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

function arrayLiteral(reading: Reading, frame: mut<Frame>, node: Construct<Use>, type: TypeId): ExpressionId | null {
    const element = reading.program.types.argument(type, 0);
    const form = valueType(frame.link, element);
    let items = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part)) {
            throw new Error("Only individual initializers form a fixed array literal");
        }
        const value = writeUse(reading, frame, part.value);
        if (value === null) {
            return null;
        }
        const source = deliveredType(reading, part.value);
        const item = typedInput(frame, source, element, true, value);
        const name = frame.link.tree.bindings.add(new Binding(null));
        frame.statement(new Variable(name, form, item));
        const place = reference(frame.link.tree, name);
        items.append(movedOut(frame.link, element, place));
        complete(reading, frame, part.install);
    }
    const array = list(frame.link.tree, items);
    const result = save(reading, frame, node.receiver, array);
    complete(reading, frame, node.complete);
    return result;
}

function firstFails(reading: Reading, frame: Frame, type: TypeId, part: ConstructionPart<Use>): boolean {
    if (!is<Initializer<Use>>(part) || !frame.link.layout.releasing.requiresPlan(type)) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        part.value.expression,
    ).kind;
    return is<Call<Use, Invocation>>(kind) && kind.target.fails;
}

export function writeConstruct(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
): ExpressionId | null {
    const type = reading.body.expression(id).type;
    const kind = frame.link.program.types.kind(type);
    if (kind.same(kindArray) && rowCount(node.parts) !== 0 && !reading.body.binding(node.receiver).storage.partial) {
        let direct = true;
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            if (!is<Initializer<Use>>(rowAt(node.parts, i))) {
                direct = false;
                break;
            }
        }
        if (direct) {
            return arrayLiteral(reading, frame, node, type);
        }
    }
    const collection = kind.same(kindArray) || kind.same(kindList);
    const way = kind.same(kindList) ? growsList(reading, frame, id, node) : growsNot;
    if (way !== growsNot) {
        return extendPlace(reading, frame, id, node, way);
    }
    let fields = new IdList<Expression>();
    const before = frame.unfinishedParts();
    // Mojo wants an end of the list on every way. A first item that can fail comes before the list.
    const late = collection && rowCount(node.parts) !== 0 && firstFails(reading, frame, type, rowAt(node.parts, 0));
    if (collection) {
        if (!late) {
            const value = filled(frame, type);
            settle(reading, frame, node.receiver, value);
        }
    } else {
        frame.link.initializers.append(type);
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<Initializer<Use>>(part)) {
            const value = writeUse(reading, frame, part.value);
            if (value === null) {
                return null;
            }
            if (late && i === 0) {
                const source = reading.body.expression(part.value.expression).type;
                const named = frame.temporary(value, false);
                const item = onward(frame.link, source, named);
                const fresh = filled(frame, type);
                settle(reading, frame, node.receiver, fresh);
                installField(reading, frame, node.receiver, part, item);
            } else if (collection) {
                installField(reading, frame, node.receiver, part, value);
            } else {
                const last = i + 1 === rowCount(node.parts);
                const item = last ? value : partName(reading, frame, node.receiver, part.position, value);
                recordField(frame, type, part, item, fields);
                complete(reading, frame, part.install);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = writeUse(reading, frame, part.source);
            if (value === null) {
                return null;
            }
            appendRange(reading, frame, node.receiver, part, value);
        } else {
            const value = writeUse(reading, frame, part.source);
            if (value === null) {
                return null;
            }
            installGroup(reading, frame, part, value);
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                const saved = field.value.save;
                let item: ExpressionId | null = null;
                if (saved !== null && rowCount(part.parts) !== 0) {
                    const source = frame.local(saved);
                    const type = reading.body.binding(saved).type;
                    item = is<MoveValue>(field.value.access) ? movedOut(frame.link, type, source) : source;
                    complete(reading, frame, field.value.observe);
                } else {
                    item = writeUse(reading, frame, field.value);
                }
                if (item === null) {
                    return null;
                }
                const named = partName(reading, frame, node.receiver, field.position, item);
                recordField(frame, type, field, named, fields);
                complete(reading, frame, field.install);
            }
        }
    }
    complete(reading, frame, node.complete);
    if (collection) {
        return frame.local(node.receiver);
    }
    frame.finishParts(before);
    return newObject(frame.link, type, move(fields));
}
