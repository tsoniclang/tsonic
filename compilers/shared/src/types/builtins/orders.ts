// Part 26 §6 and machine-evaluation §Admission.
import { appendNumber } from "../../base/text/digits.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import {
    type Kind,
    kindBoolean,
    kindNominal,
    kindInt8,
    kindInt16,
    kindInt32,
    kindInt64,
    kindUInt8,
    kindUInt16,
    kindUInt32,
    kindUInt64,
} from "../domains/domains.js";
import type { TypeId } from "../rows/type-rows.js";

export function atomicInteger(kind: Kind): boolean {
    return (
        kind.same(kindInt8) ||
        kind.same(kindInt16) ||
        kind.same(kindInt32) ||
        kind.same(kindInt64) ||
        kind.same(kindUInt8) ||
        kind.same(kindUInt16) ||
        kind.same(kindUInt32) ||
        kind.same(kindUInt64)
    );
}

export function atomicElement(kind: Kind, address: boolean): boolean {
    return kind.same(kindBoolean) || atomicInteger(kind) || (kind.same(kindNominal) && address);
}

export class MemoryOrder implements ImplicitlyCopyable {
    readonly code: uint32;

    constructor(code: uint32) {
        this.code = code;
    }
    same(other: MemoryOrder): boolean {
        return this.code === other.code;
    }
}

// The existing static argument and the closed machine action share one order.
export type Order = MemoryOrder;

export const relaxed = new MemoryOrder(0);
export const acquire = new MemoryOrder(1);
export const release = new MemoryOrder(2);
export const acquireRelease = new MemoryOrder(3);
export const sequential = new MemoryOrder(4);

// Only a template can have an unresolved, static uint8 parameter.
export type OrderArgument = MemoryOrder | TypeId;
export class OrderChoice implements ImplicitlyCopyable {
    readonly success: OrderArgument;
    readonly failure: OrderArgument | null;

    constructor(success: OrderArgument, failure: OrderArgument | null) {
        this.success = success;
        this.failure = failure;
    }
}

export function permitsLoad(order: Order): boolean {
    return order.same(relaxed) || order.same(acquire) || order.same(sequential);
}

export function permitsStore(order: Order): boolean {
    return order.same(relaxed) || order.same(release) || order.same(sequential);
}

export function permitsUpdate(order: Order): boolean {
    return order.code <= sequential.code;
}

function permits(load: boolean, store: boolean, order: Order): boolean {
    if (load) {
        return permitsLoad(order);
    }
    if (store) {
        return permitsStore(order);
    }
    return permitsUpdate(order);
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
function refused(load: boolean, store: boolean, input: uint32, actual: Order): OrderMismatch {
    let text = createText();
    appendText(text, input === 2 ? "failure order " : "memory order ");
    let seen = false;
    for (let code: uint32 = 0; code <= sequential.code; code += 1) {
        if (!permits(load, store, new MemoryOrder(code))) {
            continue;
        }
        if (seen) {
            appendText(text, ", ");
        }
        appendNumber(text, code);
        seen = true;
    }
    return new OrderMismatch(input, finishText(text), actual.code);
}

// The element type comes first. Check every known order, including a failure
// order written after an open success order. The same positions survive projection.
export function badOrder(
    load: boolean,
    store: boolean,
    success: OrderArgument,
    failure: OrderArgument | null,
): OrderMismatch | null {
    if (is<MemoryOrder>(success) && !permits(load, store, success)) {
        return refused(load, store, 1, success);
    }
    if (is<MemoryOrder>(failure) && !permitsLoad(failure)) {
        return refused(true, false, 2, failure);
    }
    return null;
}
