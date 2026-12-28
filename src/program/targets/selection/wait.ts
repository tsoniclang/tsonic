// Part 24 §2. Only the broker imports the low-level wait operations.
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { ordinaryForm } from "../../../core/bodies/function.js";
import type { ExternalKey, InstanceId, InstanceKey } from "../../../core/storage/key.js";
import type { ClassLayout } from "../../../core/storage/layout.js";
import { type borrow, type ImplicitlyCopyable, move, type uint32 } from "../../../platform/core.js";
import { liveQuestion } from "../../../signatures/inputs/runtime.js";
import { kindBoolean, kindError, kindInt32, kindInt64, kindNominal, kindTask, kindUInt32, kindVoid } from "../../../types/domains/domains.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import { runtimeFunction } from "./providers.js";

export class BrokerNames {
    readyWhile: string;
    handle: string;
    wake: string;
    wait: string;
    cancel: string;
    shutdown: string;
    idle: string;

    constructor() {
        this.readyWhile = "";
        this.handle = "";
        this.wake = "";
        this.wait = "";
        this.cancel = "";
        this.shutdown = "";
        this.idle = "";
    }

    at(index: uint32): string {
        if (index === 0) return this.readyWhile;
        if (index === 1) return this.handle;
        if (index === 2) return this.wake;
        if (index === 3) return this.wait;
        if (index === 4) return this.cancel;
        return index === 5 ? this.shutdown : this.idle;
    }
}

export class BrokerPlan {
    readonly endpoint: TypeId;
    readonly handleType: TypeId;
    readonly readyWhile: InstanceId;
    readonly handle: InstanceId;
    readonly wake: InstanceId;
    readonly wait: InstanceId;
    readonly cancel: InstanceId;
    readonly shutdown: InstanceId;
    readonly idle: InstanceId;

    constructor(program: Program, ids: IdList<InstanceKey>) {
        this.readyWhile = ids.at(0);
        this.handle = ids.at(1);
        this.wake = ids.at(2);
        this.wait = ids.at(3);
        this.cancel = ids.at(4);
        this.shutdown = ids.at(5);
        this.idle = ids.at(6);
        this.endpoint = program.input(program.at(program.instance(this.readyWhile).signature.inputs, 0)).type;
        this.handleType = program.instance(this.handle).signature.result;
    }
}

export function handle(program: Program, type: TypeId): boolean {
    if (program.types.open(type) || !program.types.kind(type).same(kindNominal)) return false;
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    return layout !== null && !layout.requiresFinish && program.copies(type);
}

function endpointOf(program: Program, endpoint: TypeId): boolean {
    if (!handle(program, endpoint) || !program.rows.implicit(endpoint)) return false;
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const external = program.external(new Id<ExternalKey>(i));
        const role = external.rules.effects.runtime ?? "";
        if (role === "io.standard" && !external.signature.result.same(endpoint)) return false;
        if (role === "io.close" && !program.input(program.at(external.signature.inputs, 0)).type.same(endpoint)) return false;
    }
    return true;
}

function accepts(program: Program, id: InstanceId, position: uint32): boolean {
    const source = program.instance(id);
    const signature = source.signature;
    const count: uint32 = position === 0 ? 3 : position === 3 ? 2 : position === 2 || position === 4 ? 1 : 0;
    if (signature.inputs.count !== count) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const input = program.input(program.at(signature.inputs, slot));
        if (program.types.open(input.type)) return false;
        if (position === 0 && slot === 2) {
            if (!input.content.owned() || !liveQuestion(program.types, input.type)) return false;
            continue;
        }
        if (!input.content.read()) return false;
        const kind = program.types.kind(input.type);
        if (position === 0 && slot === 1 && !kind.same(kindBoolean)) return false;
        if (position === 3 && !kind.same(slot === 0 ? kindInt32 : kindUInt32)) return false;
    }
    const result = signature.result;
    if (position === 0) return program.types.kind(result).same(kindTask) && program.types.kind(program.types.argument(result, 0)).same(kindVoid);
    if (position === 1) return handle(program, result);
    if (position === 6) return program.types.kind(result).same(kindInt64);
    return program.types.kind(result).same(position === 3 ? kindBoolean : kindVoid);
}

// Both private entry tables require distinct, ordinary host functions.
export function runtimeEntry(program: Program, instance: string, module: string, name: string,
    prior: IdList<InstanceKey>): InstanceId | null {
    if (name === "") return null;
    const id = runtimeFunction(program, instance, module, name);
    if (id === null || program.kernels.deviceOnly(id.position)) return null;
    const source = program.instance(id);
    if (!source.form.same(ordinaryForm) || source.signature.receiver || !source.signature.content.owned()) return null;
    for (let i: uint32 = 0; i < prior.count(); i += 1) if (id.same(prior.at(i))) return null;
    return id;
}

export class EventPlan implements ImplicitlyCopyable {
    readonly eventOwner: InstanceId;
    readonly offer: InstanceId;

    constructor(eventOwner: InstanceId, offer: InstanceId) {
        this.eventOwner = eventOwner;
        this.offer = offer;
    }
}

// The executor transfers the whole report once and keeps a refused or replacement failure.
export function offerPlan(program: Program, instance: string, module: string, owner: string, name: string): EventPlan | null {
    let prior = new IdList<InstanceKey>();
    const trigger = runtimeEntry(program, instance, module, owner, prior);
    if (trigger === null) return null;
    const accessor = program.instance(trigger).signature;
    if (accessor.inputs.count !== 0 || !handle(program, accessor.result)) return null;
    prior.append(trigger);
    const id = runtimeEntry(program, instance, module, name, prior);
    if (id === null) return null;
    const signature = program.instance(id).signature;
    if (signature.inputs.count !== 2 || !program.types.kind(signature.result).same(kindVoid)) return null;
    const error = program.input(program.at(signature.inputs, 0));
    const task = program.input(program.at(signature.inputs, 1));
    if (!error.content.owned() || !program.types.kind(error.type).same(kindError)) return null;
    if (!task.content.read() || !program.types.kind(task.type).same(kindBoolean)) return null;
    return new EventPlan(trigger, id);
}

export function brokerPlan(program: Program, instance: string, module: string, names: BrokerNames): BrokerPlan | null {
    let ids = new IdList<InstanceKey>();
    for (let i: uint32 = 0; i < 7; i += 1) {
        const id = runtimeEntry(program, instance, module, names.at(i), ids);
        if (id === null || !accepts(program, id, i)) return null;
        ids.append(id);
    }
    const plan = new BrokerPlan(program, ids);
    if (!endpointOf(program, plan.endpoint) || plan.endpoint.same(plan.handleType)) return null;
    if (!program.input(program.at(program.instance(plan.wake).signature.inputs, 0)).type.same(plan.handleType)) return null;
    if (!program.input(program.at(program.instance(plan.cancel).signature.inputs, 0)).type.same(plan.endpoint)) return null;
    return move(plan);
}
