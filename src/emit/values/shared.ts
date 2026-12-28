// The operations of `Shared`, `Weak`, `Atomic` and `Mutex`, and the text of an error.
import { IdList } from "@base/identity/list";
import type { BuiltInTarget, Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindBoolean, kindShared } from "@types/domains/domains";
import { builtAtomic, builtAtomicExchange, builtCompareExchange, builtFetchAdd, builtErrorText, type BuiltIn, builtLoad, builtLock, builtMutex, builtShared, builtStore, builtUpgrade,
    builtWeaken } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAtomicAdd, runtimeAtomicCompare, runtimeAtomicExchange, runtimeAtomicLoad, runtimeAtomicStore,
    runtimeLockmutex, type RuntimeName, runtimeUpgradeweak, runtimeWeakof } from "../../runtime/catalog.js";
import { CountName, type Type } from "../../tree/type.js";
import { type Expression, ListLiteral, Specialize } from "../../tree/expression.js";
import { intrinsicInt, intrinsicInt64, intrinsicUInt8 } from "../../tree/intrinsic.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { requirePlace } from "../adapters/apply.js";
import { binary, type ExpressionId, integer, invoke, invoke1, member, method0, named, reference, take, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { Frame } from "../frame/frame.js";
import { input, inputType, plainCall } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { initialCell } from "../types/cell.js";
import { rawPointer } from "../../layout/class.js";
import { upgradeName, valueType } from "../types/typing.js";

// failure.text
function errorText(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const error = input(frame, source, operation, 0);
    return member(frame.link.tree, error, "text");
}

// Shared[P, atomic](value), or Mutex[P](value): the type of the result with the value.
function made(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const value = input(frame, source, operation, 0);
    const result = operation.result;
    if (result === null) throw new Error("Expected a result for a resource constructor");
    const output = source.slot(result).type;
    // A literal needs the list type before the cell wraps it in an optional.
    if (is<ListLiteral>(frame.link.tree.expressions.at(value)) && source.program.types.kind(output).same(kindShared)) {
        const payload = source.program.types.argument(output, 0);
        if (source.layout.sharedCell(source.program, payload)) {
            const form = valueType(frame.link, payload);
            const list = frame.keep(value, form);
            const moved = take(frame.link.tree, list);
            return sharedOwner(frame.link, output, moved);
        }
    }
    return sharedOwner(frame.link, output, value);
}

export function sharedOwner(link: mut<Link>, output: TypeId, value: ExpressionId): ExpressionId {
    const type = valueType(link, output);
    const callee = typeValue(link.tree, type);
    const payload = link.program.types.argument(output, 0);
    const cell = link.program.types.kind(output).same(kindShared) && link.layout.sharedCell(link.program, payload);
    const item = cell ? initialCell(link, payload, value) : value;
    return invoke1(link.tree, callee, item);
}

// The pointer conversion preserves a nonnull address on the supported 64-bit hosts.
function toWord(link: mut<Link>, payload: TypeId, value: ExpressionId): ExpressionId {
    const pointer = rawPointer(link.program.classLayout(payload));
    if (!pointer && !link.program.types.kind(payload).same(kindBoolean)) return value;
    let word = value;
    if (pointer) {
        const address = link.plain(intrinsicInt);
        const read = typeValue(link.tree, address);
        word = invoke1(link.tree, read, value);
    }
    const type = link.plain(pointer ? intrinsicInt64 : intrinsicUInt8);
    const callee = typeValue(link.tree, type);
    return invoke1(link.tree, callee, word);
}

function fromWord(link: mut<Link>, payload: TypeId, word: ExpressionId): ExpressionId {
    if (link.program.types.kind(payload).same(kindBoolean)) {
        const zero = integer(link.tree, 0);
        return binary(link.tree, operatorNotEqual, word, zero);
    }
    if (!rawPointer(link.program.classLayout(payload))) return word;
    const address = link.plain(intrinsicInt);
    const convert = typeValue(link.tree, address);
    const bits = invoke1(link.tree, convert, word);
    const input = named(link.tree, "unsafe_from_address", bits);
    const type = valueType(link, payload);
    const make = typeValue(link.tree, type);
    return invoke1(link.tree, make, input);
}

// Atomic[Int32](value)
function atomic(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const value = input(frame, source, operation, 0);
    const result = operation.result;
    if (result === null) throw new Error("Expected a result for an atomic constructor");
    const type = source.slot(result).type;
    const given = toWord(frame.link, source.program.types.argument(type, 0), value);
    const form = valueType(frame.link, type);
    const callee = typeValue(frame.link.tree, form);
    return invoke1(frame.link.tree, callee, given);
}

function atomicName(built: BuiltIn): RuntimeName {
    if (built.same(builtLoad)) return runtimeAtomicLoad;
    if (built.same(builtStore)) return runtimeAtomicStore;
    if (built.same(builtCompareExchange)) return runtimeAtomicCompare;
    if (built.same(builtAtomicExchange)) return runtimeAtomicExchange;
    if (built.same(builtFetchAdd)) return runtimeAtomicAdd;
    throw new Error("No ordered operation for this resource");
}

// Static orders are absent from the runtime operands. Every value is prepared exactly once.
function ordered(frame: mut<Frame>, source: Source, operation: Call, target: BuiltInTarget): ExpressionId {
    const orders = target.orders;
    if (orders === null) throw new Error("An atomic operation needs its closed orders");
    const payload = source.program.types.argument(inputType(source, operation, 0), 0);
    let parameters = new IdList<Type>();
    parameters.append(frame.link.plain(new CountName(orders.success.code)));
    const failure = orders.failure;
    if (failure !== null) parameters.append(frame.link.plain(new CountName(failure.code)));
    const binding = frame.link.runtime(atomicName(target.operation));
    const types = frame.link.tree.types.run(parameters);
    const callee = frame.link.tree.expressions.add(new Specialize(binding, types));
    let given = new IdList<Expression>();
    const place = input(frame, source, operation, 0);
    if (!target.operation.same(builtLoad)) requirePlace(frame.link, place);
    given.append(place);
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) {
        const value = input(frame, source, operation, position);
        given.append(toWord(frame.link, payload, value));
    }
    const word = invoke(frame.link.tree, callee, given);
    return target.operation.same(builtStore) ? word : fromWord(frame.link, payload, word);
}

// The operations that are one call of the runtime with the same inputs.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    if (operation.same(builtLock)) return runtimeLockmutex;
    if (operation.same(builtWeaken)) return runtimeWeakof;
    return operation.same(builtUpgrade) ? runtimeUpgradeweak : null;
}

// An operation of a resource of the language.
export function resourceCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, target: BuiltInTarget): ExpressionId {
    const built = target.operation;
    if (built.same(builtWeaken) || built.same(builtUpgrade)) {
        const payload = source.program.types.argument(inputType(source, operation, 0), 0);
        if (frame.link.layout.sharedCell(source.program, payload)) {
            const handle = input(frame, source, operation, 0);
            if (built.same(builtWeaken)) {
                const pointer = member(frame.link.tree, handle, "cell");
                return method0(frame.link.tree, pointer, "copy");
            }
            const binding = frame.link.common(upgradeName(payload));
            const upgrade = reference(frame.link.tree, binding);
            return invoke1(frame.link.tree, upgrade, handle);
        }
        if (frame.link.layout.nativeShared(source.program, payload)) {
            const owner = input(frame, source, operation, 0);
            if (built.same(builtUpgrade)) return method0(frame.link.tree, owner, "try_upgrade");
            const result = operation.result;
            if (result === null) throw new Error("Expected a weak handle result");
            const type = valueType(frame.link, source.slot(result).type);
            const constructor = typeValue(frame.link.tree, type);
            const from = named(frame.link.tree, "downgrade", owner);
            return invoke1(frame.link.tree, constructor, from);
        }
    }
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name);
    if (built.same(builtErrorText)) return errorText(frame, source, operation);
    if (built.same(builtShared) || built.same(builtMutex)) return made(frame, source, operation);
    if (built.same(builtAtomic)) return atomic(frame, source, operation);
    if (target.orders !== null) return ordered(frame, source, operation, target);
    throw new Error("An operation that does not belong here");
}
