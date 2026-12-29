import { KernelChecks, KernelPlan } from "./kernel-checks.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Origin } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { createList, type List, rowAt } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";

// One function, identified by its closed body and by the functions captured by it.
// For an arrow the build also tells where to take the values at run time.
export class FixedFunction implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly bindings: uint32;
    readonly owner: uint32;
    readonly build: OperationId | null;

    constructor(body: uint32, bindings: uint32, owner: uint32, build: OperationId | null) {
        this.body = body;
        this.bindings = bindings;
        this.owner = owner;
        this.build = build;
    }
}

// The first binding of an environment. Zero ends it, other numbers are one past a position in bindings.
export class KernelBinding implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly fixed: uint32;
    readonly rest: uint32;

    constructor(slot: SlotId, fixed: uint32, rest: uint32) {
        this.slot = slot;
        this.fixed = fixed;
        this.rest = rest;
    }
}

// A body of BodyList with its static arguments. Calls to a native operation stay on the verified operation.
export class KernelInstance {
    // The original method use distinguishes scratch reached through a shared body.
    readonly methodSite: Origin | null;
    readonly body: uint32;
    readonly bindings: uint32;
    // Operation and zero to the selected instance, in the same table as this one.
    // For calls by a native device operation, the second key is the input position plus one.
    calls: PairIndex;
    // The fixed function of a call through a value, a build, or a function input, under the same keys.
    functions: PairIndex;
    // Static function held by a slot, including whole transfers.
    values: PairIndex;
    checks: KernelChecks;

    constructor(body: uint32, bindings: uint32, methodSite: Origin | null) {
        this.methodSite = methodSite;
        this.body = body;
        this.bindings = bindings;
        this.calls = new PairIndex();
        this.functions = new PairIndex();
        this.values = new PairIndex();
        this.checks = new KernelChecks();
    }
}

// One value of the environment. A captured function contributes its own values in order.
export class KernelCapture implements ImplicitlyCopyable {
    readonly fixed: uint32;
    readonly position: uint32;
    readonly value: SlotId;
    readonly type: TypeId;
    readonly use: Origin;

    constructor(fixed: uint32, position: uint32, value: SlotId, type: TypeId, use: Origin) {
        this.fixed = fixed;
        this.position = position;
        this.value = value;
        this.type = type;
        this.use = use;
    }
}

export class KernelLaunch {
    readonly host: uint32;
    readonly operation: OperationId;
    // Includes the receiver of a method.
    readonly input: uint32;
    readonly kernel: uint32;
    readonly entry: uint32;
    captures: List<KernelCapture>;
    plan: KernelPlan;
    // Positions in the device table, the entry first.
    devices: Uint32Vector;

    constructor(host: uint32, operation: OperationId, input: uint32, kernel: uint32, entry: uint32) {
        this.host = host;
        this.operation = operation;
        this.input = input;
        this.kernel = kernel;
        this.entry = entry;
        this.captures = createList<KernelCapture>();
        this.plan = new KernelPlan();
        this.devices = new Uint32Vector(0xffff_ffff);
    }
}

// A host function and a device function never share an instance, even when both have the empty environment.
export class Kernels {
    // Positions counted from the first input, including a receiver.
    inputs: PairIndex;
    // Closed bodies that occur as a device function and have no ordinary use.
    exclusive: PairIndex;
    functions: List<FixedFunction>;
    bindings: List<KernelBinding>;
    hosts: List<KernelInstance>;
    devices: List<KernelInstance>;
    launches: List<KernelLaunch>;

    constructor() {
        this.inputs = new PairIndex();
        this.exclusive = new PairIndex();
        this.functions = createList<FixedFunction>();
        this.bindings = createList<KernelBinding>();
        this.hosts = createList<KernelInstance>();
        this.devices = createList<KernelInstance>();
        this.launches = createList<KernelLaunch>();
    }

    kernelInput(body: uint32, position: uint32): boolean {
        return this.inputs.lookup(body, position) !== null;
    }
    deviceOnly(body: uint32): boolean {
        return this.exclusive.lookup(body, 0) !== null;
    }

    fixed(environment: uint32, slot: SlotId): uint32 | null {
        for (let key = environment; key !== 0;) {
            const binding = rowAt(this.bindings, key - 1);
            if (binding.slot.same(slot)) {
                return binding.fixed;
            }
            key = binding.rest;
        }
        return null;
    }
}
