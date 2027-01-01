import { intrinsicSwap } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { onlyArm } from "../../layout/union.js";
import { declaredType, valueType } from "../types/typing.js";
import { Cleanup, type Field } from "@core/storage/layout";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import { BindingRef, type StatementRef } from "@core/bodies/structure";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { captureIndex } from "../../selection/frames.js";
import type { Order } from "../../selection/flow/order.js";
import type { Loose, Splits } from "../../selection/flow/splits.js";
import type { Binding } from "../../tree/binding.js";
import { type Expression, Receiver, Reference } from "../../tree/expression.js";
import { Assign, Evaluate, Variable } from "../../tree/statement.js";
import {
    type ExpressionId,
    invoke0,
    invoke2,
    method1,
    reference,
    take,
    typeValue,
    shown,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { PackedValue, storedField } from "../values/packed.js";
import { bindParts } from "./parts.js";
import { movable, movedOut } from "./moved.js";
import { newObject } from "../adapters/apply.js";
import { projectField } from "../expressions/projection.js";
import { contentType, keepType } from "../types/typing.js";
import { ConstructorBody, type Form } from "@program/targets/control/bodies";
import { FieldPath, type Location } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";

export function splitRecords(reading: Reading, frame: mut<Frame>, statement: StatementRef): void {
    const joint = frame.link.names.records.order(frame.body).whenWhole();
    if (joint !== null && joint.position === statement.position) {
        joinParts(reading, frame);
    }
    const splits: borrow<Splits | null> = frame.splits;
    if (splits === null || frame.link.inDevice()) {
        return;
    }
    let owners = new Uint32Vector(0xffff_ffff);
    for (let i: uint32 = 0; i < splits.count(); i += 1) {
        const owner = splits.at(i, statement);
        if (owner !== null) {
            owners.append(owner);
            owners.append(splits.path(i) ?? 0xffff_ffff);
        }
    }
    for (let i: uint32 = 0; i < owners.count(); i += 2) {
        const root = new BindingRef(reading.body.owner, owners.at(i));
        splitRecord(reading, frame, root);
        const path = owners.at(i + 1);
        if (path !== 0xffff_ffff && frame.unfinished(root, 0) !== null) {
            const expression = rowAt(frame.link.names.records.order(frame.body).paths, path);
            const place: borrow<Location | null> = reading.body.expression(expression).place;
            if (place !== null && rowCount(place.path) > 1) {
                splitPath(reading, frame, place);
            }
        }
    }
}

// var kind, code = report^.unpack()
function splitRecord(reading: Reading, frame: mut<Frame>, id: BindingRef): void {
    const type = reading.body.binding(id).type;
    const home = rowAt(frame.storage, id.position);
    const name = frame.link.names.methods.transfer(type);
    if (
        name === null ||
        frame.kept(id) ||
        home.field !== null ||
        captureIndex(reading.body.signature, id.position) !== null ||
        frame.unfinished(id, 0) !== null
    ) {
        return;
    }
    const explicitEnd = home.explicitEnd;
    const object = frame.local(id);
    const some = loosely(frame, id, null);
    const row = frame.link.tree.expressions.at(object);
    if (explicitEnd && !(some && is<Receiver>(row))) {
        return;
    }
    if (!(is<Reference>(row) || (some && is<Receiver>(row))) || !movable(frame.link.tree, object)) {
        return;
    }
    bindRecord(frame, id, type, object, name);
}

function bindRecord(
    frame: mut<Frame>,
    id: BindingRef | ExpressionId,
    type: TypeId,
    object: ExpressionId,
    name: string,
): void {
    const cleanup = frame.link.program.cleanup(type);
    if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
        return;
    }
    const count = fieldRun(frame.link.program, type).count;
    let bindings = new IdList<Binding>();
    let places = new IdList<Expression>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        const binding = frame.link.localName(field.name);
        const place = reference(frame.link.tree, binding);
        if (is<PackedValue>(storedField(frame.link, type, i, place, field.type))) {
            return;
        }
        bindings.append(binding);
        places.append(place);
    }
    const owner = take(frame.link.tree, object);
    bindParts(frame, type, owner, name, bindings);
    for (let i: uint32 = 0; i < count; i += 1) {
        const place = places.at(i);
        const previous = frame.unfinished(id, i);
        if (previous !== null) {
            const field = fieldAt(frame.link.program, type, i);
            const next = field.content.owned() ? movedOut(frame.link, field.type, place) : place;
            frame.statement(new Assign(previous, next));
            const child = frame.link.names.methods.transfer(field.type);
            if (child !== null && frame.unfinished(previous, 0) !== null) {
                bindRecord(frame, previous, field.type, previous, child);
            }
        } else if (is<BindingRef>(id) && loosely(frame, id, i)) {
            const field = fieldAt(frame.link.program, type, i);
            const home = partKeep(frame, field);
            const value = movedOut(frame.link, field.type, place);
            const fill = method1(frame.link.tree, home, "fill", value);
            frame.statement(new Evaluate(fill, true));
            keepPart(frame, id, i, home);
        } else {
            frame.part(id, i, place);
        }
    }
}

// Each enclosing field already has a variable before its own unpack.
export function splitPath(reading: Reading, frame: mut<Frame>, place: Location): ExpressionId | null {
    const root = place.root;
    if (!is<BindingRef>(root) || frame.link.inDevice() || reading.body.canSuspend) {
        return null;
    }
    const binding = reading.body.binding(root);
    if (!binding.storage.partial || !binding.mode.owned()) {
        return null;
    }
    if (binding.name === null || frame.link.names.records.order(frame.body).refilled.at(root.position) === 0) {
        splitRecord(reading, frame, root);
    }
    let parent: ExpressionId | null = null;
    let type = binding.type;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const step = rowAt(place.path, i);
        if (!is<FieldPath>(step)) {
            return null;
        }
        if (parent === null) {
            parent = frame.unfinished(root, step.index);
        } else {
            if (frame.unfinished(parent, step.index) === null) {
                const method = frame.link.names.methods.transfer(type);
                if (method === null || !movable(frame.link.tree, parent)) {
                    return null;
                }
                bindRecord(frame, parent, type, parent, method);
            }
            parent = frame.unfinished(parent, step.index);
        }
        if (parent === null) {
            return null;
        }
        type = step.type;
    }
    return parent;
}

// A later whole use needs the original record again, but one branch can leave without refilling this optional.
export function leaveEmpty(
    reading: Reading,
    frame: mut<Frame>,
    place: Location,
    value: ExpressionId,
): ExpressionId | null {
    const root = place.root;
    if (!is<BindingRef>(root) || rowCount(place.path) !== 1 || frame.link.inDevice() || reading.body.canSuspend) {
        return null;
    }
    const owner = reading.body.binding(root);
    if (!owner.mode.owned() || !owner.storage.partial || frame.unfinished(root, 0) !== null || frame.kept(root)) {
        return null;
    }
    const order: borrow<Order> = frame.link.names.records.order(frame.body);
    if (order.whole.at(root.position) === 0 || order.refilled.at(root.position) === 0) {
        return null;
    }
    const step = rowAt(place.path, 0);
    if (!is<FieldPath>(step) || onlyArm(reading.program, step.type) === null) {
        return null;
    }
    const cleanup = reading.program.cleanup(owner.type);
    if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
        return null;
    }
    const field = fieldAt(reading.program, owner.type, step.index);
    if (!field.content.owned()) {
        return null;
    }
    const name = frame.link.localName(field.name);
    const type = valueType(frame.link, step.type);
    const none = frame.link.tree.addExpression(absent);
    frame.statement(new Variable(name, type, none));
    const other = reference(frame.link.tree, name);
    const swap = frame.link.plain(intrinsicSwap);
    const operation = typeValue(frame.link.tree, swap);
    const exchange = invoke2(frame.link.tree, operation, other, value);
    frame.statement(new Evaluate(exchange, true));
    return other;
}

export function refreshParts(reading: Reading, frame: mut<Frame>, place: Location | null): void {
    if (place === null || rowCount(place.path) !== 0 || !is<BindingRef>(place.root)) {
        return;
    }
    const root = place.root;
    const first = frame.unfinished(root, 0);
    if (first === null || frame.link.tree.keptIn(first) !== null) {
        return;
    }
    const type = reading.body.binding(root).type;
    const name = frame.link.names.methods.transfer(type);
    if (name !== null) {
        const object = frame.local(root);
        bindRecord(frame, root, type, object, name);
    }
}

// Whether a flag decides about the end of this field, or of any part of the record.
function loosely(frame: Frame, id: BindingRef, field: uint32 | null): boolean {
    const loose: borrow<Loose | null> = frame.loose;
    if (loose === null) {
        return false;
    }
    return field === null ? loose.any(id.position) : loose.holds(id.position, field);
}

// var left = Keep[Int32](), the variable of a field that is there on some ways only.
function partKeep(frame: mut<Frame>, field: Field): ExpressionId {
    const form = contentType(frame.link, field.type, field.content);
    const keep = keepType(frame.link, field.type, form);
    const name = frame.link.localName(field.name);
    const make = typeValue(frame.link.tree, keep);
    const empty = invoke0(frame.link.tree, make);
    frame.statement(new Variable(name, keep, empty));
    return reference(frame.link.tree, name);
}

function keepPart(frame: mut<Frame>, id: BindingRef, field: uint32, home: ExpressionId): void {
    const place = shown(frame.link.tree, home, "at");
    frame.link.tree.markKept(place, home);
    frame.part(id, field, place);
}

// The object of a constructor that can fail while some of its fields are there on some ways only. Mojo follows no such
// field of `self`, so each field has a variable until the object is whole.
function looseObject(reading: Reading, frame: Frame): BindingRef | null {
    const form: borrow<Form> = reading.body.form;
    const loose: borrow<Loose | null> = frame.loose;
    const order: borrow<Order> = frame.link.names.records.order(frame.body);
    if (!is<ConstructorBody>(form) || loose === null || frame.link.inDevice()) {
        return null;
    }
    const position = form.receiver.position;
    return loose.any(position) && (order.whole.at(position) === 0 || order.whenWhole() !== null) ? form.receiver : null;
}

export function openParts(reading: Reading, frame: mut<Frame>): void {
    const id = looseObject(reading, frame);
    if (id === null) {
        return;
    }
    const type = reading.body.binding(id).type;
    const count = fieldRun(frame.link.program, type).count;
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        const object = frame.local(id);
        const place = projectField(frame, type, i, object);
        if (!field.content.owned() || frame.packed(place) !== null) {
            return;
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        const home = partKeep(frame, field);
        keepPart(frame, id, i, home);
    }
}

// The storage of the field that this place names, if the field has a variable of its own that can be empty.
export function partHome(frame: Frame, place: Location | null): ExpressionId | null {
    if (place === null || rowCount(place.path) !== 1) {
        return null;
    }
    const root = place.root;
    const step = rowAt(place.path, 0);
    if (!is<BindingRef>(root) || !is<FieldPath>(step)) {
        return null;
    }
    const part = frame.unfinished(root, step.index);
    return part === null ? null : frame.link.tree.keptIn(part);
}

// Item(Which[1](), left.take(), right.take()): the object of a constructor that fails after its last field.
export function wholeParts(frame: mut<Frame>, type: TypeId, place: Location): ExpressionId | null {
    const root = place.root;
    if (!is<BindingRef>(root) || rowCount(place.path) !== 0) {
        return null;
    }
    const first = frame.unfinished(root, 0);
    if (first === null || frame.link.tree.keptIn(first) === null) {
        return null;
    }
    const count = fieldRun(frame.link.program, type).count;
    let values = new IdList<Expression>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        const part = frame.unfinished(root, i);
        if (part === null) {
            return null;
        }
        values.append(movedOut(frame.link, field.type, part));
    }
    const form = declaredType(frame.link, frame.body.binding(root).declared, type);
    return newObject(frame.link, type, form, move(values));
}

// self.left = left.take(): the constructor ends, and its object has all fields.
export function joinParts(reading: Reading, frame: mut<Frame>): void {
    const id = looseObject(reading, frame);
    if (id === null || frame.unfinished(id, 0) === null) {
        return;
    }
    const type = reading.body.binding(id).type;
    const object = frame.local(id);
    const count = fieldRun(frame.link.program, type).count;
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        const part = frame.unfinished(id, i);
        if (part !== null) {
            const place = projectField(frame, type, i, object);
            const value = movedOut(frame.link, field.type, part);
            frame.statement(new Assign(place, value));
        }
    }
    frame.joined(id);
}
