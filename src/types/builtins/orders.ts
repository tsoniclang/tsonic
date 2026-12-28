// Part 26 §6 and machine-evaluation §Admission.
import { appendNumber } from "../../base/text/digits.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type Kind, kindBoolean, kindNominal, kindInt8, kindInt16, kindInt32, kindInt64, kindUInt8, kindUInt16, kindUInt32, kindUInt64 } from "../domains/domains.js";
import type { TypeId } from "../rows/type-rows.js";
import { type BuiltIn, builtLoad, builtStore, builtAtomicExchange, builtCompareExchange, builtFetchAdd } from "./operations.js";

export function atomicInteger(kind: Kind): boolean {
    return kind.same(kindInt8) || kind.same(kindInt16) || kind.same(kindInt32) || kind.same(kindInt64)
        || kind.same(kindUInt8) || kind.same(kindUInt16) || kind.same(kindUInt32) || kind.same(kindUInt64);
}

export function atomicElement(kind: Kind, address: boolean): boolean {
    return kind.same(kindBoolean) || atomicInteger(kind) || (kind.same(kindNominal) && address);
}

export class MemoryOrder implements ImplicitlyCopyable {
    readonly code: uint32;

    constructor(code: uint32) { this.code = code; }
    same(other: MemoryOrder): boolean { return this.code === other.code; }
}

// The existing static argument and the closed machine action share one order.
export type Order = MemoryOrder;

export const relaxed = new MemoryOrder(0);
export const acquire = new MemoryOrder(1);
export const release = new MemoryOrder(2);
export const acquireRelease = new MemoryOrder(3);
export const sequential = new MemoryOrder(4);

export class AtomicOrders implements ImplicitlyCopyable {
    readonly success: MemoryOrder;
    readonly failure: MemoryOrder | null;

    constructor(success: MemoryOrder, failure: MemoryOrder | null) {
        this.success = success;
        this.failure = failure;
    }
}

// Only a template can have an unresolved, static uint8 parameter.
export type OrderArgument = MemoryOrder | TypeId;
export class PendingOrders implements ImplicitlyCopyable {
    readonly success: OrderArgument;
    readonly failure: OrderArgument | null;

    constructor(success: OrderArgument, failure: OrderArgument | null) {
        this.success = success;
        this.failure = failure;
    }
}

export type OrderChoice = AtomicOrders | PendingOrders;

// The number of written runtime operands before a compile-time order, excluding the receiver.
export function atomicValues(operation: BuiltIn): uint32 | null {
    if (operation.same(builtLoad)) return 0;
    if (operation.same(builtCompareExchange)) return 2;
    if (operation.same(builtStore) || operation.same(builtAtomicExchange) || operation.same(builtFetchAdd)) return 1;
    return null;
}

export function permitsLoad(order: Order): boolean {
    return order.same(relaxed) || order.same(acquire) || order.same(sequential);
}

export function permitsStore(order: Order): boolean {
    return order.same(relaxed) || order.same(release) || order.same(sequential);
}

export function permitsUpdate(order: Order): boolean { return order.code <= sequential.code; }

function permits(operation: BuiltIn, failure: boolean, order: Order): boolean {
    if (failure) return operation.same(builtCompareExchange) && permitsLoad(order);
    if (operation.same(builtLoad)) return permitsLoad(order);
    if (operation.same(builtStore)) return permitsStore(order);
    return atomicValues(operation) !== null && permitsUpdate(order);
}

export function mismatch(success: MemoryOrder): MemoryOrder {
    if (success.same(release)) return relaxed;
    if (success.same(acquireRelease)) return acquire;
    return success;
}

export class OrderMismatch implements ImplicitlyCopyable {
    readonly input: uint32;
    readonly expected: string;
    readonly actual: uint32;

    constructor(input: uint32, expected: string, actual: uint32) {
        this.input = input;
        this.expected = expected;
        this.actual = actual;
    }
}

// Enumerate only on refusal. The checks and the message use precisely the same domain.
function refused(operation: BuiltIn, failure: boolean, input: uint32, actual: Order): OrderMismatch {
    let text = createText();
    appendText(text, failure ? "failure order " : "memory order ");
    let seen = false;
    for (let code: uint32 = 0; code <= sequential.code; code += 1) {
        if (!permits(operation, failure, new MemoryOrder(code))) continue;
        if (seen) appendText(text, ", ");
        appendNumber(text, code);
        seen = true;
    }
    return new OrderMismatch(input, finishText(text), actual.code);
}

// The caller supplies the first order's source position. An absent success
// awaits evaluation. An open parameter is checked on substitution. Neither
// hides a known invalid failure order. The call has already passed arity.
export function badOrder(operation: BuiltIn, success: OrderArgument | null, failure: OrderArgument | null, first: uint32): OrderMismatch | null {
    if (is<MemoryOrder>(success) && !permits(operation, false, success)) {
        return refused(operation, false, first, success);
    }
    if (is<MemoryOrder>(failure) && !permits(operation, true, failure)) {
        return refused(operation, true, first + 1, failure);
    }
    return null;
}

export function selectOrders(operation: BuiltIn, success: OrderArgument, failure: OrderArgument | null): OrderChoice {
    if (!is<MemoryOrder>(success) || (failure !== null && !is<MemoryOrder>(failure))) return new PendingOrders(success, failure);
    if (!operation.same(builtCompareExchange)) return new AtomicOrders(success, null);
    return new AtomicOrders(success, failure ?? mismatch(success));
}
