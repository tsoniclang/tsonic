// Shared LLD 9 §7 and checked-program, Atomic call facts.
import { is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type Kind, kindInt8, kindInt16, kindInt32, kindInt64, kindUInt8, kindUInt16, kindUInt32, kindUInt64 } from "../domains/domains.js";
import type { TypeId } from "../rows/type-rows.js";
import { type BuiltIn, builtLoad, builtStore, builtAtomicExchange, builtCompareExchange, builtFetchAdd } from "./operations.js";

export function atomicInteger(kind: Kind): boolean {
    return kind.same(kindInt8) || kind.same(kindInt16) || kind.same(kindInt32) || kind.same(kindInt64)
        || kind.same(kindUInt8) || kind.same(kindUInt16) || kind.same(kindUInt32) || kind.same(kindUInt64);
}

export class MemoryOrder implements ImplicitlyCopyable {
    readonly code: uint32;

    constructor(code: uint32) { this.code = code; }
    same(other: MemoryOrder): boolean { return this.code === other.code; }
}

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

export function permits(operation: BuiltIn, order: MemoryOrder): boolean {
    if (order.code > sequential.code) return false;
    if (operation.same(builtLoad)) return !order.same(release) && !order.same(acquireRelease);
    if (operation.same(builtStore)) return !order.same(acquire) && !order.same(acquireRelease);
    return atomicValues(operation) !== null;
}

export function mismatch(success: MemoryOrder): MemoryOrder {
    if (success.same(release)) return relaxed;
    if (success.same(acquireRelease)) return acquire;
    return success;
}

export function permitsFailure(success: MemoryOrder, failure: MemoryOrder): boolean {
    return permits(builtLoad, failure) && failure.code <= mismatch(success).code;
}

export function selectOrders(operation: BuiltIn, success: OrderArgument, failure: OrderArgument | null): OrderChoice {
    if (!is<MemoryOrder>(success) || (failure !== null && !is<MemoryOrder>(failure))) return new PendingOrders(success, failure);
    if (!operation.same(builtCompareExchange)) return new AtomicOrders(success, null);
    return new AtomicOrders(success, failure ?? mismatch(success));
}
