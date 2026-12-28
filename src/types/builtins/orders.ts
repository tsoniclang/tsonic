// Shared LLD 9 §7 and checked-program, Atomic call facts.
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

function permits(operation: BuiltIn, order: Order): boolean {
    if (operation.same(builtLoad)) return permitsLoad(order);
    if (operation.same(builtStore)) return permitsStore(order);
    return atomicValues(operation) !== null && permitsUpdate(order);
}

export function mismatch(success: MemoryOrder): MemoryOrder {
    if (success.same(release)) return relaxed;
    if (success.same(acquireRelease)) return acquire;
    return success;
}

export function permitsFailure(success: MemoryOrder, failure: MemoryOrder): boolean {
    return permitsUpdate(success) && permitsLoad(failure) && failure.code <= mismatch(success).code;
}

// Part 26 §6. Return a static argument offset, never a runtime input.
// An absent success is awaiting evaluation. An open parameter is checked
// on substitution. Neither hides a known invalid failure order.
export function badOrder(operation: BuiltIn, success: OrderArgument | null, failure: OrderArgument | null): uint32 | null {
    if (is<MemoryOrder>(success) && !permits(operation, success)) return 0;
    if (failure === null) return null;
    if (!operation.same(builtCompareExchange)) return 1;
    if (!is<MemoryOrder>(failure)) return null;
    const allowed = is<MemoryOrder>(success) ? permitsFailure(success, failure) : permitsLoad(failure);
    return allowed ? null : 1;
}

export function selectOrders(operation: BuiltIn, success: OrderArgument, failure: OrderArgument | null): OrderChoice {
    if (!is<MemoryOrder>(success) || (failure !== null && !is<MemoryOrder>(failure))) return new PendingOrders(success, failure);
    if (!operation.same(builtCompareExchange)) return new AtomicOrders(success, null);
    return new AtomicOrders(success, failure ?? mismatch(success));
}
