// The operations of `Shared`, `Weak`, `Atomic` and `Mutex`, and the text of an error.
import type { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut } from "@platform/core";
import { kindBoolean, kindShared } from "@types/domains/domains";
import { builtAtomic, builtErrorText, type BuiltIn, builtLoad, builtLock, builtMutex, builtShared, builtStore, builtUpgrade,
    builtWeaken } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeLendstate, runtimeLockmutex, type RuntimeName, runtimeUpgradeweak, runtimeWeakof } from "../../runtime/catalog.js";
import { ListLiteral } from "../../tree/expression.js";
import { intrinsicUInt8 } from "../../tree/intrinsic.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { runtimeCall } from "../adapters/apply.js";
import { binary, type ExpressionId, integer, invoke1, load, member, method0, method1, named, reference, take, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { Frame } from "../frame/frame.js";
import { input, inputType, plainCall } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { initialCell } from "../types/cell.js";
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

function truths(source: Source, payload: TypeId): boolean { return source.program.types.kind(payload).same(kindBoolean); }

// The number for a truth value, which is what Mojo changes in one step.
function asNumber(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    const type = frame.link.plain(intrinsicUInt8);
    const callee = typeValue(frame.link.tree, type);
    return invoke1(frame.link.tree, callee, value);
}

// Atomic[Int32](value)
function atomic(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const value = input(frame, source, operation, 0);
    const result = operation.result;
    if (result === null) throw new Error("Expected a result for an atomic constructor");
    const type = source.slot(result).type;
    const given = truths(source, source.program.types.argument(type, 0)) ? asNumber(frame, value) : value;
    const form = valueType(frame.link, type);
    const callee = typeValue(frame.link.tree, form);
    return invoke1(frame.link.tree, callee, given);
}

// x.load(), or x.load() != 0 for a truth value
function loaded(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const payload = source.program.types.argument(inputType(source, operation, 0), 0);
    const place = input(frame, source, operation, 0);
    const value = method0(frame.link.tree, place, "load");
    if (!truths(source, payload)) return value;
    const zero = integer(frame.link.tree, 0);
    return binary(frame.link.tree, operatorNotEqual, value, zero);
}

// lendstate(x)[].store(value): the program has a loan for reading, and Mojo asks for one for change.
function stored(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const payload = source.program.types.argument(inputType(source, operation, 0), 0);
    const place = input(frame, source, operation, 0);
    const value = input(frame, source, operation, 1);
    const given = truths(source, payload) ? asNumber(frame, value) : value;
    const pointer = runtimeCall(frame.link, runtimeLendstate, place);
    const target = load(frame.link.tree, pointer, true);
    return method1(frame.link.tree, target, "store", given);
}

// The operations that are one call of the runtime with the same inputs.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    if (operation.same(builtLock)) return runtimeLockmutex;
    if (operation.same(builtWeaken)) return runtimeWeakof;
    return operation.same(builtUpgrade) ? runtimeUpgradeweak : null;
}

// An operation of a resource of the language.
export function resourceCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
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
    if (built.same(builtLoad)) return loaded(frame, source, operation);
    if (built.same(builtStore)) return stored(frame, source, operation);
    throw new Error("An operation that does not belong here");
}
