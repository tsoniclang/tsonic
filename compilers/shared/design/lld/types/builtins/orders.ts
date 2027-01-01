/** [lld]
 * Data and work: Atomic element domains and legal order combinations
 * Excludes: target capabilities
 */

import { design } from "../../design.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type Kind } from "../domains/domains.js";
import type { TypeId } from "../rows/type-rows.js";

export function atomicInteger(kind: Kind): boolean {
    design();
}

export function atomicElement(kind: Kind, address: boolean): boolean {
    design();
}

export class MemoryOrder implements ImplicitlyCopyable {
    readonly code: uint32;

    constructor(code: uint32) {
        this.code = code;
    }
    same(other: MemoryOrder): boolean {
        design();
    }
}

export const relaxed = new MemoryOrder(0);
export const acquire = new MemoryOrder(1);
export const release = new MemoryOrder(2);
export const acquireRelease = new MemoryOrder(3);
export const sequential = new MemoryOrder(4);

export type OrderArgument = MemoryOrder | TypeId;
export class OrderChoice implements ImplicitlyCopyable {
    readonly success: OrderArgument;
    readonly failure: OrderArgument | null;

    constructor(success: OrderArgument, failure: OrderArgument | null) {
        design();
    }
}

export function permitsLoad(order: MemoryOrder): boolean {
    design();
}

export function permitsStore(order: MemoryOrder): boolean {
    design();
}

export function permitsUpdate(order: MemoryOrder): boolean {
    design();
}

export class OrderMismatch implements ImplicitlyCopyable {
    readonly input: uint32;
    readonly expected: string;
    readonly actual: uint32;

    constructor(input: uint32, expected: owned<string>, actual: uint32) {
        design();
    }
}

export function badOrder(
    load: boolean,
    store: boolean,
    success: OrderArgument,
    failure: OrderArgument | null,
): OrderMismatch | null {
    design();
}
