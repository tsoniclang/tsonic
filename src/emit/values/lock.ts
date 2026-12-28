import { IdList } from "@base/identity/list";
import type { BuiltInTarget } from "@core/operations/call";
import { builtFetchAdd } from "@types/builtins/operations";
import type { OperationId } from "@core/operations/operation";
import type { TypeId } from "@types/rows/type-rows";
import { domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32, domainUInt64, domainUInt8 } from "@names/declarations/standard";
import { Error, is, type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { formBoolean, NumberShape, PlainShape, ResourceShape, type Shape } from "../../layout/model/shape.js";
import { wayAcross, wayLocal } from "../../layout/counts.js";
import { type RuntimeFunction, runtimeCreateAtomic, runtimeCreateMutex, runtimeCreateMutexAcross, runtimeKeepLocal, runtimeLock, runtimeLockAcross,
    runtimeUnlock, runtimeUnlockAcross } from "../../runtime/catalog.js";
import { Assign, type Expression, FieldValue } from "../../tree/expression.js";
import { type Intrinsic, intrinsicAtomicsAdd, intrinsicAtomicsExchange, intrinsicAtomicsCompareExchange, intrinsicAtomicsLoad, intrinsicAtomicsStore, intrinsicBigInt64Array, intrinsicBigUint64Array, intrinsicInt16Array,
    intrinsicInt32Array, intrinsicInt8Array, intrinsicUint16Array, intrinsicUint32Array, intrinsicUint8Array } from "../../tree/intrinsic.js";
import { Evaluate, If, type Statement } from "../../tree/statement.js";
import { wrap } from "./number.js";
import { operatorAdd, operatorEqual, operatorNotEqual } from "../../tree/operator.js";
import { binary, type ExpressionId, integer, invoke, member, object, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { faultSite, type Source } from "../frame/source.js";

function payloadOf(layout: Layout, type: TypeId): TypeId {
    const shape = layout.shapes.at(type);
    const payload = is<ResourceShape>(shape) ? shape.payload : null;
    if (payload === null) throw new Error("Expected a resource with a value");
    return payload;
}

function invoke1(link: mut<Link>, needed: RuntimeFunction, input: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(input);
    return link.invoke(needed, inputs);
}

// A checked atomic holds an integer or a boolean. Another width could truncate a store.
export function atomicArray(shape: Shape): Intrinsic {
    if (is<PlainShape>(shape) && shape.form.same(formBoolean)) return intrinsicUint8Array;
    if (is<NumberShape>(shape)) {
        const domain = shape.domain;
        if (domain.same(domainInt8)) return intrinsicInt8Array;
        if (domain.same(domainInt16)) return intrinsicInt16Array;
        if (domain.same(domainInt32)) return intrinsicInt32Array;
        if (domain.same(domainInt64)) return intrinsicBigInt64Array;
        if (domain.same(domainUInt8)) return intrinsicUint8Array;
        if (domain.same(domainUInt16)) return intrinsicUint16Array;
        if (domain.same(domainUInt32)) return intrinsicUint32Array;
        if (domain.same(domainUInt64)) return intrinsicBigUint64Array;
    }
    throw new Error("Expected an integer or boolean atomic payload");
}

function atomicStorage(layout: Layout, type: TypeId): Intrinsic | null {
    const array = atomicArray(layout.shapes.at(payloadOf(layout, type)));
    return layout.threads.at(type).same(wayAcross) ? array : null;
}

// { value }, or createAtomic(Int32Array, value) with a byte for a boolean.
export function createAtomic(link: mut<Link>, layout: Layout, type: TypeId, value: ExpressionId): ExpressionId {
    const array = atomicStorage(layout, type);
    if (array === null) {
        let fields = new IdList<FieldValue>();
        fields.append(link.tree.fields.add(new FieldValue("value", value)));
        return object(link.tree, fields);
    }
    let inputs = new IdList<Expression>();
    inputs.append(link.tree.expressions.add(array));
    inputs.append(value);
    return link.invoke(runtimeCreateAtomic, inputs);
}

// cell.value, or Atomics.load(cell, 0)
export function loadAtomic(link: mut<Link>, layout: Layout, type: TypeId, cell: ExpressionId): ExpressionId {
    if (atomicStorage(layout, type) === null) return member(link.tree, cell, "value");
    let inputs = new IdList<Expression>();
    inputs.append(cell);
    inputs.append(integer(link.tree, 0));
    const target = link.tree.expressions.add(intrinsicAtomicsLoad);
    const value = invoke(link.tree, target, inputs);
    if (!layout.shapes.form(payloadOf(layout, type)).same(formBoolean)) return value;
    const zero = integer(link.tree, 0);
    return binary(link.tree, operatorNotEqual, value, zero);
}

// cell.value = value, or Atomics.store(cell, 0, value)
export function storeAtomic(link: mut<Link>, layout: Layout, type: TypeId, cell: ExpressionId, value: ExpressionId): ExpressionId {
    if (atomicStorage(layout, type) === null) {
        const place = member(link.tree, cell, "value");
        return link.tree.expressions.add(new Assign(place, value));
    }
    let inputs = new IdList<Expression>();
    inputs.append(cell);
    inputs.append(integer(link.tree, 0));
    inputs.append(value);
    const target = link.tree.expressions.add(intrinsicAtomicsStore);
    return invoke(link.tree, target, inputs);
}

// Every checked order can use the sequentially consistent shared update.
// The orders are compile-time facts and add no runtime operands.
export function atomicUpdate(frame: mut<Frame>, layout: Layout, target: BuiltInTarget, values: IdList<Expression>): ExpressionId {
    const add = target.operation.same(builtFetchAdd);
    const type = target.type;
    if (atomicStorage(layout, type) === null) {
        const cell = frame.keep(values.at(0), null);
        const operand = frame.keep(values.at(1), null);
        const place = member(frame.link.tree, cell, "value");
        const old = frame.keep(place, "previous");
        let replacement = operand;
        if (add) {
            const payload = layout.shapes.at(payloadOf(layout, type));
            if (!is<NumberShape>(payload)) throw new Error("Expected an integer fetchAdd payload");
            const sum = binary(frame.link.tree, operatorAdd, old, operand);
            replacement = wrap(frame.link.tree, payload.domain, sum);
        }
        const write = frame.link.tree.expressions.add(new Assign(place, replacement));
        frame.statement(new Evaluate(write));
        return old;
    }
    let inputs = new IdList<Expression>();
    inputs.append(values.at(0));
    inputs.append(integer(frame.link.tree, 0));
    inputs.append(values.at(1));
    const action = frame.link.tree.expressions.add(add ? intrinsicAtomicsAdd : intrinsicAtomicsExchange);
    const old = invoke(frame.link.tree, action, inputs);
    if (!layout.shapes.form(payloadOf(layout, type)).same(formBoolean)) return old;
    const zero = integer(frame.link.tree, 0);
    return binary(frame.link.tree, operatorNotEqual, old, zero);
}

// Return the value observed by the operation, including on a failed comparison.
export function compareExchange(frame: mut<Frame>, layout: Layout, type: TypeId, values: IdList<Expression>): ExpressionId {
    if (atomicStorage(layout, type) === null) {
        const cell = frame.keep(values.at(0), null);
        const expected = frame.keep(values.at(1), null);
        const desired = frame.keep(values.at(2), null);
        const place = member(frame.link.tree, cell, "value");
        const old = frame.keep(place, "previous");
        const same = binary(frame.link.tree, operatorEqual, old, expected);
        const write = frame.link.tree.expressions.add(new Assign(place, desired));
        let yes = new IdList<Statement>();
        yes.append(frame.link.tree.addStatement(new Evaluate(write)));
        const block = frame.link.tree.block(yes);
        frame.statement(new If(same, block, null));
        return old;
    }
    let inputs = new IdList<Expression>();
    inputs.append(values.at(0));
    inputs.append(integer(frame.link.tree, 0));
    inputs.append(values.at(1));
    inputs.append(values.at(2));
    const target = frame.link.tree.expressions.add(intrinsicAtomicsCompareExchange);
    const old = invoke(frame.link.tree, target, inputs);
    if (!layout.shapes.form(payloadOf(layout, type)).same(formBoolean)) return old;
    const zero = integer(frame.link.tree, 0);
    return binary(frame.link.tree, operatorNotEqual, old, zero);
}

export function createMutex(link: mut<Link>, layout: Layout, type: TypeId, value: ExpressionId): ExpressionId {
    const way = layout.threads.at(type);
    if (!way.same(wayAcross)) {
        const made = invoke1(link, runtimeCreateMutex, value);
        return way.same(wayLocal) ? invoke1(link, runtimeKeepLocal, made) : made;
    }
    const payload = payloadOf(layout, type);
    const store = link.store(payload);
    let inputs = new IdList<Expression>();
    inputs.append(integer(link.tree, layout.memory.size(payload)));
    inputs.append(reference(link.tree, store));
    inputs.append(value);
    return link.invoke(runtimeCreateMutexAcross, inputs);
}

// lock(mutex, "Lock", site, start, end), or lockAcross(mutex, load, "Lock", site, start, end)
export function lock(frame: mut<Frame>, source: Source, id: OperationId, type: TypeId, mutex: ExpressionId): ExpressionId {
    const across = source.layout.threads.at(type).same(wayAcross);
    let inputs = new IdList<Expression>();
    inputs.append(mutex);
    if (across) {
        const load = frame.link.load(payloadOf(source.layout, type));
        inputs.append(reference(frame.link.tree, load));
    }
    frame.locate(inputs, faultSite(source, id, "Lock"));
    return frame.link.invoke(across ? runtimeLockAcross : runtimeLock, inputs);
}

// The end of a guard. In shared memory it writes the value back.
export function unlock(link: mut<Link>, layout: Layout, type: TypeId, guard: ExpressionId): ExpressionId {
    if (!layout.threads.at(type).same(wayAcross)) return invoke1(link, runtimeUnlock, guard);
    const store = link.store(payloadOf(layout, type));
    let inputs = new IdList<Expression>();
    inputs.append(guard);
    inputs.append(reference(link.tree, store));
    return link.invoke(runtimeUnlockAcross, inputs);
}

// The value inside a `Mutex` that is released itself.
export function locked(link: mut<Link>, layout: Layout, type: TypeId, mutex: ExpressionId): ExpressionId {
    if (!layout.threads.at(type).same(wayAcross)) return member(link.tree, mutex, "value");
    const load = link.load(payloadOf(layout, type));
    let inputs = new IdList<Expression>();
    inputs.append(member(link.tree, mutex, "data"));
    inputs.append(integer(link.tree, 0));
    const callee = reference(link.tree, load);
    return invoke(link.tree, callee, inputs);
}
