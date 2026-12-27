import { Await, Background } from "@core/operations/control";
import { wholeSlot } from "@core/bodies/fillers";
import { Write } from "@core/operations/transfer";
import { isResult, type Slot, type SlotId } from "@core/storage/slot";
import type { Outline } from "@program/rows/outline";
import { kindTask } from "@types/domains/domains";
import { runtimeFailure, runtimeObserved } from "../../runtime/catalog.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { BuiltInTarget, type Call, SlotTarget, type Target, ValueTarget } from "@core/operations/call";
import type { ExternalKey, InstanceId, InstanceKey } from "@core/storage/key";
import type { OperationId } from "@core/operations/operation";
import type { Taken } from "@core/storage/place";
import { appends, type BuiltIn, builtAtomic, builtError, builtErrorText, builtLoad, builtLock, builtMap, builtMatch, builtMutex,
    builtSet, builtShared, builtStore, builtUpgrade, builtWeaken, familyList, familyMap, familyText } from "@types/builtins/operations";
import type { Types } from "@types/formation/formation";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { rowCount } from "@platform/list";
import type { Loans } from "../../layout/loans/addresses.js";
import { MapShape, replaceable } from "../../layout/model/shape.js";
import { type Expression, Sequence } from "../../tree/expression.js";
import { create, type ExpressionId, invoke, member, nothing, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { append, listCall, reusesList } from "./list.js";
import { createAtomic, createMutex, loadAtomic, lock, storeAtomic } from "../values/lock.js";
import { mapCall, newMap } from "./map.js";
import { patternCall } from "../values/pattern.js";
import { replacedBy } from "../../layout/loans/place.js";
import { takenType } from "../../layout/model/place.js";
import { Address, behind, handed, incoming, Stored } from "../values/place.js";
import { assign, give } from "../slots/result.js";
import { share, upgrade } from "../values/shared.js";
import type { Source } from "../frame/source.js";
import { reusesText, textCall } from "../values/text.js";
import { unknownCall } from "../values/unknown.js";
import { memberName, receiver } from "../values/view.js";

// Whether the operation uses a value that it takes more than once. Then all open expressions get names first.
export function reusesInput(source: Source, operation: Call): boolean {
    const target = operation.target;
    if (is<BuiltInTarget>(target)) {
        // The place is read and written. A loan that only names it is made of names already.
        const loan = replacedBy(source.code.body.rows, operation);
        if (loan !== null) return source.named(loan) === null;
        // A position is looked for in the text that is searched.
        if (target.operation.same(builtMatch)) return operation.inputs.count === 3;
        return reusesList(target.operation) || reusesText(target.operation);
    }
    return is<SlotTarget>(target);
}

function inputAt(source: Source, operation: Call, position: uint32): Taken {
    return source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
}

// The storage that gets the input of a function call. Built-ins use their own operations.
function inputNode(source: Source, operation: Call, position: uint32): uint32 {
    const target = operation.target;
    const loans: borrow<Loans> = source.layout.loans;
    if (is<Id<InstanceKey>>(target)) return loans.input(source.program, source.layout.bodies, target, position);
    if (is<Id<ExternalKey>>(target)) return loans.outside();
    if (is<ValueTarget>(target)) return loans.functionInput(takenType(source.program, source.code.body.rows, target.callee), position);
    if (!is<SlotTarget>(target)) throw new Error("Expected a function call");
    return loans.member(takenType(source.program, source.code.body.rows, inputAt(source, operation, 0)), target.position, position);
}

// The node of the place that a function of the program returns, or null.
function instanceResult(source: Source, id: InstanceId): uint32 | null {
    const signature = source.program.rows.instances.at(id).signature;
    if (!replaceable(source.program.types, signature.result, signature.content.mutable())) return null;
    return source.layout.loans.result(source.program, source.layout.bodies, source.layout.bodies.instance(id));
}

// The node of the place that the call returns, or null.
function resultNode(source: Source, operation: Call): uint32 | null {
    const target = operation.target;
    if (is<Id<InstanceKey>>(target)) return instanceResult(source, target);
    if (is<Id<ExternalKey>>(target)) {
        const signature = source.program.rows.externals.at(target).signature;
        return replaceable(source.program.types, signature.result, signature.content.mutable()) ? source.layout.loans.outside() : null;
    }
    if (is<ValueTarget>(target)) {
        const type = takenType(source.program, source.code.body.rows, target.callee);
        const types: borrow<Types> = source.program.types;
        if (!replaceable(types, types.resultType(type), types.resultBinding(type).access.mutable())) return null;
        return source.layout.loans.functionResult(source.program, type);
    }
    if (!is<SlotTarget>(target)) return null;
    const seen = takenType(source.program, source.code.body.rows, inputAt(source, operation, 0));
    const known = source.layout.views.function(source.program, seen, target.position);
    if (known === null || instanceResult(source, known) === null) return null;
    return source.layout.loans.member(seen, target.position, operation.inputs.count);
}

function add(inputs: mut<IdList<Expression>>, value: Stored): void {
    inputs.append(value.value);
    const key = value.key;
    if (key !== null) inputs.append(key);
}

// The function, before the inputs are read.
function callee(frame: mut<Frame>, source: Source, target: Target): ExpressionId {
    if (is<ValueTarget>(target)) return behind(frame, source, target.callee);
    if (is<Id<InstanceKey>>(target)) {
        const binding = frame.link.instance(source.program, target);
        return reference(frame.link.tree, binding);
    }
    if (!is<Id<ExternalKey>>(target)) throw new Error("An open call in a program");
    const binding = frame.link.external(source.program, target);
    return reference(frame.link.tree, binding);
}

// shape.draw, with shape.value as the first input
function method(frame: mut<Frame>, source: Source, operation: Call, target: SlotTarget, inputs: mut<IdList<Expression>>): ExpressionId {
    const view = inputAt(source, operation, 0);
    const seen = takenType(source.program, source.code.body.rows, view);
    const value = behind(frame, source, view);
    const node = source.layout.loans.member(seen, target.position, 0);
    const first = receiver(frame.link.tree, source.layout, seen, value, node);
    add(inputs, first);
    return member(frame.link.tree, value, memberName(source.layout, seen, target.position));
}

// Static inputs can also have ordinary uses. Only the native operation loses its callable.
function kernel(source: Source, target: Target, position: uint32): boolean {
    if (!is<Id<ExternalKey>>(target) || rowCount(source.program.kernels.launches) === 0) return false;
    return source.program.rows.externals.at(target).rules.input(position).calls.kernel;
}

function invocation(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const target = operation.target;
    let inputs = new IdList<Expression>();
    const start: uint32 = is<SlotTarget>(target) ? 1 : 0;
    const called = is<SlotTarget>(target) ? method(frame, source, operation, target, inputs) : callee(frame, source, target);
    for (let position = start; position < operation.inputs.count; position += 1) {
        const value = incoming(frame, source, inputAt(source, operation, position), inputNode(source, operation, position));
        if (kernel(source, target, position)) {
            let parts = new IdList<Expression>();
            parts.append(value.value);
            parts.append(nothing(frame.link.tree));
            const run = frame.link.tree.expressions.run(parts);
            inputs.append(frame.link.tree.expressions.add(new Sequence(run)));
        } else add(inputs, value);
    }
    const node = resultNode(source, operation);
    if (node !== null && source.layout.loans.addressed(node) && source.layout.loans.key(node) === null) {
        const keys = frame.keys();
        inputs.append(keys);
    }
    return invoke(frame.link.tree, called, inputs);
}

// The result as its slot takes it.
function returned(frame: mut<Frame>, source: Source, operation: Call, value: ExpressionId): Stored {
    const node = resultNode(source, operation);
    const slot = operation.result;
    if (node === null || slot === null || !source.layout.loans.addressed(node)) return new Stored(value, null);
    const known = source.layout.loans.key(node);
    const key = known === null ? frame.returnedKey() : null;
    return handed(frame.link.tree, source.layout.loans, new Address(value, key, known), source.node(slot));
}

// The call of an operation of the language, or null if nothing is left to do.
function builtIn(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, target: BuiltInTarget): ExpressionId | null {
    const wanted: BuiltIn = target.operation;
    if (wanted.same(builtMap) || wanted.same(builtSet)) return newMap(frame, source, target.type);
    let inputs = new IdList<Expression>();
    inputs.append(behind(frame, source, inputAt(source, operation, 0)));
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) {
        inputs.append(incoming(frame, source, inputAt(source, operation, position), null).value);
    }
    const first = inputs.at(0);
    if (wanted.family.same(familyMap) || is<MapShape>(source.layout.shapes.at(target.type))) return mapCall(frame, source, operation, target, inputs);
    if (appends(wanted)) return append(frame, source, target, inputs, takenType(source.program, source.code.body.rows, inputAt(source, operation, 2)));
    if (wanted.family.same(familyList)) return listCall(frame, source, id, target, inputs);
    if (wanted.family.same(familyText)) return textCall(frame, source, id, target, inputs);
    if (wanted.same(builtShared)) return share(frame.link, source.layout, target.type, first);
    if (wanted.same(builtUpgrade)) return upgrade(frame.link, source.layout, target.type, first);
    if (wanted.same(builtAtomic)) return createAtomic(frame.link, source.layout, target.type, first);
    if (wanted.same(builtMutex)) return createMutex(frame.link, source.layout, target.type, first);
    if (wanted.same(builtError)) {
        const binding = frame.link.runtime(runtimeFailure);
        const error = reference(frame.link.tree, binding);
        return create(frame.link.tree, error, inputs);
    }
    if (wanted.same(builtErrorText)) return member(frame.link.tree, first, "message");
    if (wanted.same(builtWeaken)) return first;
    if (wanted.same(builtLoad)) return loadAtomic(frame.link, source.layout, target.type, first);
    if (wanted.same(builtStore)) return storeAtomic(frame.link, source.layout, target.type, first, inputs.at(1));
    if (wanted.same(builtLock)) return lock(frame, source, id, target.type, first);
    return unknownCall(frame, source, target, first) ?? patternCall(frame, source, id, target, inputs);
}

// const old = this.count; this.count = 0;
function replace(frame: mut<Frame>, source: Source, homes: Homes, operation: Call): void {
    const place = behind(frame, source, inputAt(source, operation, 0));
    const value = incoming(frame, source, inputAt(source, operation, 1), null).value;
    const result = operation.result;
    if (result !== null && homes.read(result)) give(frame, source, homes, result, new Stored(place, null));
    assign(frame, place, value);
}

// The producer can omit an observer only for a direct transfer in this block.
function storedTask(source: Source, outline: Outline, id: OperationId, slot: SlotId): boolean {
    const row = source.slot(slot);
    if (!row.content.owned() || !source.program.types.kind(row.type).same(kindTask)) return false;
    const next = outline.following(source.code.body.rows, id);
    if (next === null) return true;
    const operation = source.code.body.rows.operations.at(next).operation;
    if (is<Background>(operation)) return !operation.value.same(slot);
    if (is<Write>(operation)) {
        const value = operation.value;
        const to = wholeSlot(source.code.body.rows, operation.place);
        if (to === null || !is<Id<Slot>>(value) || !value.same(slot)) return true;
        return !isResult(source.slot(to));
    }
    if (!is<Await>(operation)) return true;
    const task = operation.task;
    return !is<Id<Slot>>(task) || !task.same(slot);
}

export function call(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, outline: Outline): void {
    const operation = source.code.body.rows.operations.at(id).operation;
    if (!is<Call>(operation)) throw new Error("Expected a call");
    if (replacedBy(source.code.body.rows, operation) !== null) {
        replace(frame, source, homes, operation);
        return;
    }
    const target = operation.target;
    const value = is<BuiltInTarget>(target) ? builtIn(frame, source, id, operation, target) : invocation(frame, source, operation);
    if (value === null) return;
    const result = operation.result;
    if (result === null || !homes.read(result)) {
        frame.effect(value);
        return;
    }
    const kept = storedTask(source, outline, id, result) ? frame.link.invoke1(runtimeObserved, value) : value;
    const stored = returned(frame, source, operation, kept);
    give(frame, source, homes, result, stored);
}
