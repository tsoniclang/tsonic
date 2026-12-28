// LLD 10. Order parameters belong to the instruction, never the operand list.
import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import { type Atomic, CompareExchange, Exchange, Init, Load, Store, validWord } from "@core/operations/machine";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindBoolean } from "@types/domains/domains";
import type { Carrier } from "@types/rows/carrier";
import { type RuntimeName, runtimeAddresscompare, runtimeAddressexchange, runtimeAddressload, runtimeAddressstore,
    runtimeAtomicAdd, runtimeAtomicCompare, runtimeAtomicExchange, runtimeAtomicLoad, runtimeAtomicStore } from "../../runtime/catalog.js";
import { type Expression, Specialize } from "../../tree/expression.js";
import { intrinsicUInt8 } from "../../tree/intrinsic.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { CountName, type Type } from "../../tree/type.js";
import { requirePlace } from "../adapters/apply.js";
import { plainInvoke } from "../adapters/view.js";
import { binary, type ExpressionId, integer, invoke, reference, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { input } from "../slots/operand.js";
import type { TypeId } from "@types/rows/type-rows";
import { atomicAddress, valueType } from "../types/typing.js";

export function wordName(op: Atomic, pointer: boolean): RuntimeName {
    if (is<Load>(op.action)) return pointer ? runtimeAddressload : runtimeAtomicLoad;
    if (is<Store>(op.action)) return pointer ? runtimeAddressstore : runtimeAtomicStore;
    if (is<Exchange>(op.action)) return pointer ? runtimeAddressexchange : runtimeAtomicExchange;
    if (is<CompareExchange>(op.action)) return pointer ? runtimeAddresscompare : runtimeAtomicCompare;
    if (pointer || is<Init>(op.action)) throw new Error("Invalid ordered word operation");
    return runtimeAtomicAdd;
}

function ordered(link: mut<Link>, op: Atomic, address: boolean): ExpressionId {
    const binding = link.runtime(wordName(op, address));
    if (address) return reference(link.tree, binding);
    const success = op.order;
    if (success === null) throw new Error("An atomic access needs an order");
    let params = new IdList<Type>();
    params.append(link.plain(new CountName(success.code)));
    const failure = op.failure;
    if (failure !== null) params.append(link.plain(new CountName(failure.code)));
    const types = link.tree.types.run(params);
    return link.tree.expressions.add(new Specialize(binding, types));
}

export function wordCall(frame: mut<Frame>, source: Source, call: Call, op: Atomic, carrier: Carrier, owner: TypeId): ExpressionId {
    const kind = source.program.types.kind(carrier.element);
    const address = atomicAddress(frame.link, carrier.element);
    if (!validWord(op, kind, address)) throw new Error("Invalid element for the selected atomic operation");
    const init = is<Init>(op.action);
    const byte = kind.same(kindBoolean);
    let values = new IdList<Expression>();
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        const value = input(frame, source, call, i);
        if (!init && i === 0) {
            requirePlace(frame.link, value);
            values.append(value);
        } else values.append(byte ? plainInvoke(frame.link, intrinsicUInt8, value) : value);
    }
    if (init) {
        const type = valueType(frame.link, owner);
        const make = typeValue(frame.link.tree, type);
        return invoke(frame.link.tree, make, values);
    }
    const functionName = ordered(frame.link, op, address);
    const result = invoke(frame.link.tree, functionName, values);
    if (!byte || is<Store>(op.action)) return result;
    const zero = integer(frame.link.tree, 0);
    return binary(frame.link.tree, operatorNotEqual, result, zero);
}
