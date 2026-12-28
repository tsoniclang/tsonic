import { MachineTarget } from "@core/operations/machine";
import { emitMachine } from "./machine-call.js";
import { Await, Background } from "@core/operations/control";
import { wholeSlot } from "@core/bodies/fillers";
import { Write } from "@core/operations/transfer";
import { isResult, type Slot, type SlotId } from "@core/storage/slot";
import { directNext } from "../frame/next.js";
import { kindTask } from "@types/domains/domains";
import { runtimeFailure, runtimeObserved } from "../../runtime/catalog.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { BuiltInTarget, type Call, SlotTarget, type Target, ValueTarget } from "@core/operations/call";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import type { OperationId } from "@core/operations/operation";
import type { Taken } from "@core/storage/place";
import { appends, type BuiltIn, builtAtomic, builtAtomicExchange, builtFetchAdd, builtCompareExchange, builtError, builtNativeError, builtErrorText, builtLoad, builtLock, builtMap, builtMatch, builtTest, builtMutex,
    builtSet, builtShared, builtStore, builtUpgrade, builtWeaken, familyList, familyMap, familyText } from "@types/builtins/operations";
import type { Types } from "@types/formation/formation";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { rowCount } from "@platform/list";
import { returnsPlace, takesPlace } from "../../layout/loans/forms.js";
import type { CallSignature } from "@core/storage/signature";
import { ListShape, MapShape, replaceable } from "../../layout/model/shape.js";
import { Assign, Element, type Expression, Sequence, Spread } from "../../tree/expression.js";
import { create, type ExpressionId, invoke, list, member, nothing, reference } from "../frame/expression.js";
import type { Growth } from "./growth.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { append, listCall, reusesList } from "./list.js";
import { atomicUpdate, compareExchange, createAtomic, createMutex, loadAtomic, lock, storeAtomic } from "../values/lock.js";
import { mapCall, newMap } from "./map.js";
import { patternCall } from "../values/pattern.js";
import { replacedBy } from "../../layout/loans/place.js";
import { takenType } from "../../layout/model/place.js";
import { Address, behind, content, incoming, Stored } from "../values/place.js";
import { assign, give } from "../slots/result.js";
import { share, upgrade } from "../values/shared.js";
import type { Source } from "../frame/source.js";
import { reusesText, textCall } from "../values/text.js";
import { unknownCall } from "../values/unknown.js";
import { memberName } from "../../layout/model/view.js";
import { receiver } from "../values/view.js";

// Whether the operation uses a value that it takes more than once. Then all open expressions get names first.
export function reusesInput(source: Source, operation: Call): boolean {
    const target = operation.target;
    if (is<MachineTarget>(target)) return true;
    if (is<BuiltInTarget>(target)) {
        // The place is read and written. A loan that only names it is made of names already.
        const loan = replacedBy(source.code.body, operation);
        if (loan !== null) return source.named(loan) === null;
        // A position is looked for in the text that is searched.
        if (target.operation.same(builtTest)) return true;
        if (target.operation.same(builtMatch)) return operation.inputs.count === 3;
        return reusesList(target.operation) || reusesText(target.operation);
    }
    if (!is<SlotTarget>(target)) return false;
    const type = takenType(source.program, source.code.body, inputAt(source, operation, 0));
    return source.layout.classes.delivery(type) === null;
}

function inputAt(source: Source, operation: Call, position: uint32): Taken {
    return source.code.body.taken(source.code.body.at(operation.inputs, position));
}

// Requirements carry the receiver and result even when no concrete class is selected.
function signature(source: Source, operation: Call): CallSignature {
    const target = operation.target;
    if (is<Id<InstanceKey>>(target)) return source.program.instance(target).signature;
    if (is<Id<ExternalKey>>(target)) return source.program.external(target).signature;
    if (!is<SlotTarget>(target)) throw new Error("Expected a call with a signature");
    const type = takenType(source.program, source.code.body, inputAt(source, operation, 0));
    return source.program.requirement(source.program.requirementAt(type, target.position)).signature;
}

function locationInput(source: Source, operation: Call, position: uint32): boolean {
    const target = operation.target;
    if (is<Id<InstanceKey>>(target) && source.layout.inputs.at(source.program, target, position)) return false;
    if (!is<ValueTarget>(target)) return takesPlace(source.program, signature(source, operation), position);
    const type = takenType(source.program, source.code.body, target.callee);
    const types: borrow<Types> = source.program.types;
    return replaceable(types, types.parameterType(type, position), types.parameterAccess(type, position).mutable());
}

function locationResult(source: Source, operation: Call): boolean {
    const target = operation.target;
    if (is<BuiltInTarget>(target)) return false;
    if (!is<ValueTarget>(target)) return returnsPlace(source.program, signature(source, operation));
    const type = takenType(source.program, source.code.body, target.callee);
    const types: borrow<Types> = source.program.types;
    return replaceable(types, types.resultType(type), types.resultBinding(type).access.mutable());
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
    const value = behind(frame, source, view);
    const type = takenType(source.program, source.code.body, view);
    const direct = source.layout.classes.delivery(type);
    if (direct !== null) {
        const instance = source.program.at(source.program.delivery(direct).functions, target.position);
        if (source.layout.classes.method(instance.position)) {
            return member(frame.link.tree, value, source.layout.classes.name(source.program, instance));
        }
        inputs.append(value);
        const binding = frame.link.instance(source.program, instance);
        return reference(frame.link.tree, binding);
    }
    const first = receiver(frame.link.tree, value, locationInput(source, operation, 0));
    add(inputs, first);
    return member(frame.link.tree, value, memberName(target.position));
}

// Static inputs can also have ordinary uses. Only the native operation loses its callable.
function kernel(source: Source, target: Target, position: uint32): boolean {
    if (!is<Id<ExternalKey>>(target) || rowCount(source.program.kernels.launches) === 0) return false;
    return source.program.external(target).rules.input(position).calls.kernel;
}

function invocation(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const target = operation.target;
    let inputs = new IdList<Expression>();
    let start: uint32 = 0;
    let called: ExpressionId;
    if (is<SlotTarget>(target)) {
        called = method(frame, source, operation, target, inputs);
        start = 1;
    } else if (is<Id<InstanceKey>>(target) && source.layout.classes.method(target.position)) {
        const object = behind(frame, source, inputAt(source, operation, 0));
        called = member(frame.link.tree, object, source.layout.classes.name(source.program, target));
        start = 1;
    } else called = callee(frame, source, target);
    for (let position = start; position < operation.inputs.count; position += 1) {
        const value = incoming(frame, source, inputAt(source, operation, position), locationInput(source, operation, position));
        if (kernel(source, target, position)) {
            let parts = new IdList<Expression>();
            parts.append(value.value);
            parts.append(nothing(frame.link.tree));
            const run = frame.link.tree.expressions.run(parts);
            inputs.append(frame.link.tree.expressions.add(new Sequence(run)));
        } else add(inputs, value);
    }
    if (locationResult(source, operation)) inputs.append(frame.keys());
    if (is<Id<InstanceKey>>(target) && source.layout.classes.constructs(source.program, target)) {
        return create(frame.link.tree, called, inputs);
    }
    return invoke(frame.link.tree, called, inputs);
}

// The result as its slot takes it.
function returned(frame: mut<Frame>, source: Source, operation: Call, value: ExpressionId): Stored {
    const slot = operation.result;
    if (slot === null || !locationResult(source, operation)) return new Stored(value, null);
    const key = frame.returnedKey();
    if (source.addressed(slot)) return new Stored(value, key);
    return new Stored(content(frame.link.tree, new Address(value, key, null)), null);
}

// The call of an operation of the language, or null if nothing is left to do.
function operands(frame: mut<Frame>, source: Source, operation: Call): IdList<Expression> {
    let inputs = new IdList<Expression>();
    inputs.append(behind(frame, source, inputAt(source, operation, 0)));
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) {
        inputs.append(incoming(frame, source, inputAt(source, operation, position), false).value);
    }
    return move(inputs);
}

function builtIn(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, target: BuiltInTarget, used: boolean, homes: Homes): ExpressionId | null {
    const wanted: BuiltIn = target.operation;
    if (wanted.same(builtMap) || wanted.same(builtSet)) return newMap(frame, source, target.type);
    let inputs = operands(frame, source, operation);
    const first = inputs.at(0);
    if (wanted.family.same(familyMap) || is<MapShape>(source.layout.shapes.at(target.type))) return mapCall(frame, source, operation, target, inputs, used);
    if (appends(wanted)) return append(frame, source, target, inputs, takenType(source.program, source.code.body, inputAt(source, operation, 2)));
    const index = homes.arrays.index(id);
    if (index !== null) {
        const shape = source.layout.shapes.at(target.type);
        const array = is<ListShape>(shape) && shape.packed ? member(frame.link.tree, first, "data") : first;
        const dest = frame.link.tree.expressions.add(new Element(array, frame.storage.home(index)));
        return frame.link.tree.expressions.add(new Assign(dest, inputs.at(1)));
    }
    if (wanted.family.same(familyList)) return listCall(frame, source, id, target, inputs, used);
    if (wanted.family.same(familyText)) return textCall(frame, source, id, target, inputs);
    if (wanted.same(builtShared)) return share(frame.link, source.layout, target.type, first);
    if (wanted.same(builtUpgrade)) return upgrade(frame.link, source.layout, target.type, first);
    if (wanted.same(builtAtomic)) return createAtomic(frame.link, source.layout, target.type, first);
    if (wanted.same(builtMutex)) return createMutex(frame.link, source.layout, target.type, first);
    if (wanted.same(builtNativeError)) return frame.link.nativeError(first);
    if (wanted.same(builtError)) {
        const binding = frame.link.runtime(runtimeFailure);
        const error = reference(frame.link.tree, binding);
        inputs.append(frame.link.failurePlace());
        return create(frame.link.tree, error, inputs);
    }
    if (wanted.same(builtErrorText)) return member(frame.link.tree, first, "message");
    if (wanted.same(builtWeaken)) return first;
    if (wanted.same(builtLoad)) return loadAtomic(frame.link, source.layout, target.type, first);
    if (wanted.same(builtAtomicExchange) || wanted.same(builtFetchAdd)) return atomicUpdate(frame, source.layout, target, inputs);
    if (wanted.same(builtCompareExchange)) return compareExchange(frame, source.layout, target.type, inputs);
    if (wanted.same(builtStore)) return storeAtomic(frame.link, source.layout, target.type, first, inputs.at(1));
    if (wanted.same(builtLock)) return lock(frame, source, id, target.type, first);
    return unknownCall(frame, source, target, first) ?? patternCall(frame, source, id, target, inputs);
}

// const old = this.count; this.count = 0;
function replace(frame: mut<Frame>, source: Source, homes: Homes, operation: Call): void {
    const place = behind(frame, source, inputAt(source, operation, 0));
    const value = incoming(frame, source, inputAt(source, operation, 1), false).value;
    const result = operation.result;
    if (result !== null && homes.read(result)) give(frame, source, homes, result, new Stored(place, null));
    assign(frame, place, value);
}

// The producer can omit an observer only for a direct transfer in this block.
function storedTask(source: Source, id: OperationId, slot: SlotId): boolean {
    const row = source.slot(slot);
    if (!row.content.owned() || !source.program.types.kind(row.type).same(kindTask)) return false;
    const next = directNext(source.code, id);
    if (next === null) return true;
    const operation = source.code.body.row(next).operation;
    if (is<Background>(operation)) return !operation.value.same(slot);
    if (is<Write>(operation)) {
        const value = operation.value;
        const to = wholeSlot(source.code.body, operation.place);
        if (to === null || !is<Id<Slot>>(value) || !value.same(slot)) return true;
        return !isResult(source.slot(to));
    }
    if (!is<Await>(operation)) return true;
    const task = operation.task;
    return !is<Id<Slot>>(task) || !task.same(slot);
}

export function call(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, growth: Growth): void {
    const operation = source.code.body.row(id).operation;
    if (!is<Call>(operation)) throw new Error("Expected a call");
    if (replacedBy(source.code.body, operation) !== null) {
        replace(frame, source, homes, operation);
        return;
    }
    const target = operation.target;
    if (is<MachineTarget>(target)) {
        emitMachine(frame, source, homes, id, operation);
        return;
    }
    const spread = growth.spread(id);
    if (spread !== null) {
        const from = behind(frame, source, inputAt(source, operation, 0));
        let parts = new IdList<Expression>();
        parts.append(frame.link.tree.expressions.add(new Spread(from)));
        const array = list(frame.link.tree, parts);
        give(frame, source, homes, spread, new Stored(array, null));
        return;
    }
    if (is<BuiltInTarget>(target) && growth.gives(id)) {
        const inputs = operands(frame, source, operation);
        for (let i: uint32 = 0; i < inputs.count(); i += 1) frame.effect(inputs.at(i));
        growth.supplied(frame, id, target);
        return;
    }
    const result = operation.result;
    const used = result !== null && homes.read(result);
    const value = is<BuiltInTarget>(target) ? builtIn(frame, source, id, operation, target, used, homes) : invocation(frame, source, operation);
    if (value === null) return;
    if (result === null || !used) {
        frame.effect(value);
        return;
    }
    const kept = storedTask(source, id, result) ? frame.link.invoke1(runtimeObserved, value) : value;
    const stored = returned(frame, source, operation, kept);
    give(frame, source, homes, result, stored);
}
