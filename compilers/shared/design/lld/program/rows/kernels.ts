/** [lld]
 * Owns: closed device instances and launches
 * Leaves to others: choice of an output language
 */

import { design } from "../../design.js";
import { KernelChecks, KernelPlan } from "./kernel-checks.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Origin } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export class FixedFunction implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly bindings: uint32;
    readonly owner: uint32;
    readonly build: OperationId | null;

    constructor(body: uint32, bindings: uint32, owner: uint32, build: OperationId | null) {
        design();
    }
}

export class KernelBinding implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly fixed: uint32;
    readonly rest: uint32;

    constructor(slot: SlotId, fixed: uint32, rest: uint32) {
        design();
    }
}

export class KernelInstance {
    readonly methodSite: Origin | null;
    readonly body: uint32;
    readonly bindings: uint32;
    calls: PairIndex;
    functions: PairIndex;
    values: PairIndex;
    checks: KernelChecks;

    constructor(body: uint32, bindings: uint32, methodSite: Origin | null) {
        design();
    }
}

export class KernelCapture implements ImplicitlyCopyable {
    readonly fixed: uint32;
    readonly position: uint32;
    readonly value: SlotId;
    readonly type: TypeId;
    readonly use: Origin;

    constructor(fixed: uint32, position: uint32, value: SlotId, type: TypeId, use: Origin) {
        design();
    }
}

export class KernelLaunch {
    readonly host: uint32;
    readonly operation: OperationId;
    readonly input: uint32;
    readonly kernel: uint32;
    readonly entry: uint32;
    captures: List<KernelCapture>;
    plan: KernelPlan;
    devices: Uint32Vector;

    constructor(host: uint32, operation: OperationId, input: uint32, kernel: uint32, entry: uint32) {
        design();
    }
}

export class Kernels {
    inputs: PairIndex;
    exclusive: PairIndex;
    functions: List<FixedFunction>;
    bindings: List<KernelBinding>;
    hosts: List<KernelInstance>;
    devices: List<KernelInstance>;
    launches: List<KernelLaunch>;

    constructor() {
        design();
    }

    kernelInput(body: uint32, position: uint32): boolean {
        design();
    }
    deviceOnly(body: uint32): boolean {
        design();
    }

    fixed(environment: uint32, slot: SlotId): uint32 | null {
        design();
    }
}
