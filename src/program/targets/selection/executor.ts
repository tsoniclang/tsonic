// Part 24 §2. The owner loop is called by the generated driver.
import { IdList } from "../../../base/identity/list.js";
import type { InstanceId, InstanceKey } from "../../../core/storage/key.js";
import { type ImplicitlyCopyable, type uint32 } from "../../../platform/core.js";
import { action, liveQuestion, registration } from "../../../signatures/inputs/runtime.js";
import { kindAbsence, kindBoolean, kindError, kindInt32, kindUInt64, kindUnion, kindVoid } from "../../../types/domains/domains.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import { type BrokerPlan, handle, runtimeEntry } from "./wait.js";

export class ExecutorNames {
    enter: string;
    stop: string;
    port: string;
    post: string;
    run: string;
    current: string;
    subscribe: string;
    cancel: string;
    microtask: string;
    uncaught: string;
    worker: string;

    constructor() {
        this.enter = "";
        this.stop = "";
        this.port = "";
        this.post = "";
        this.run = "";
        this.current = "";
        this.subscribe = "";
        this.cancel = "";
        this.microtask = "";
        this.uncaught = "";
        this.worker = "";
    }

    at(index: uint32): string {
        if (index === 0) return this.enter;
        if (index === 1) return this.stop;
        if (index === 2) return this.port;
        if (index === 3) return this.post;
        if (index === 4) return this.run;
        if (index === 5) return this.current;
        if (index === 6) return this.subscribe;
        if (index === 7) return this.cancel;
        if (index === 8) return this.microtask;
        return index === 9 ? this.uncaught : this.worker;
    }
}

export class ExecutorPlan implements ImplicitlyCopyable {
    readonly enter: InstanceId;
    readonly stop: InstanceId;
    readonly port: InstanceId;
    readonly post: InstanceId;
    readonly run: InstanceId;
    readonly current: InstanceId;
    readonly subscribe: InstanceId;
    readonly cancel: InstanceId;
    readonly microtask: InstanceId;
    readonly uncaught: InstanceId;
    readonly worker: InstanceId;
    readonly resumeType: TypeId;
    readonly endType: TypeId;
    readonly portType: TypeId;
    readonly registerType: TypeId;
    readonly referencedType: TypeId;
    readonly deliverType: TypeId;

    constructor(program: Program, ids: IdList<InstanceKey>) {
        this.enter = ids.at(0);
        this.stop = ids.at(1);
        this.port = ids.at(2);
        this.post = ids.at(3);
        this.run = ids.at(4);
        this.current = ids.at(5);
        this.subscribe = ids.at(6);
        this.cancel = ids.at(7);
        this.microtask = ids.at(8);
        this.uncaught = ids.at(9);
        this.worker = ids.at(10);
        const inputs = program.instance(this.enter).signature.inputs;
        this.resumeType = program.input(program.at(inputs, 0)).type;
        this.endType = program.input(program.at(inputs, 1)).type;
        this.portType = program.instance(this.port).signature.result;
        const waiting = program.instance(this.subscribe).signature.inputs;
        this.registerType = program.input(program.at(waiting, 0)).type;
        this.referencedType = program.input(program.at(waiting, 2)).type;
        this.deliverType = program.input(program.at(waiting, 3)).type;
    }
}

function optionalQuestion(program: Program, type: TypeId, poll: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion) || program.types.alternativeCount(type) !== 2) return false;
    const first = program.types.alternative(type, 0);
    const second = program.types.alternative(type, 1);
    return first.same(poll) ? program.types.kind(second).same(kindAbsence) : second.same(poll) && program.types.kind(first).same(kindAbsence);
}

// Use the exact same callback contract as task.suspend, including
// ownership of the completion and its optional error.
function suspension(program: Program, id: InstanceId): boolean {
    const signature = program.instance(id).signature;
    if (signature.inputs.count !== 4 || !program.types.kind(signature.result).same(kindUInt64)) return false;
    for (let i: uint32 = 0; i < 4; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (!input.content.owned() || program.types.open(input.type)) return false;
    }
    const register = program.input(program.at(signature.inputs, 0)).type;
    const deliver = program.input(program.at(signature.inputs, 3)).type;
    return registration(program.types, register) && program.types.parameterType(register, 0).same(deliver);
}

function accepts(program: Program, id: InstanceId, position: uint32): boolean {
    const signature = program.instance(id).signature;
    if (position === 6) return suspension(program, id);
    const count: uint32 = position === 0 ? 4 : position === 3 ? 2 : position === 1 || (position >= 7 && position <= 9) ? 1 : 0;
    if (signature.inputs.count !== count) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const input = program.input(program.at(signature.inputs, slot));
        const type = input.type;
        if (program.types.open(type)) return false;
        if (position >= 8) {
            if (!input.content.owned() || !(position === 8 ? action(program.types, type) : program.types.kind(type).same(kindError))) return false;
        } else if (position === 0 && slot < 2) {
            if (!input.content.owned() || !(slot === 0 ? liveQuestion(program.types, type) : action(program.types, type))) return false;
        } else {
            if (!input.content.read()) return false;
            if (position === 3 && slot === 0) continue;
            if (!program.types.kind(type).same(position === 0 ? kindBoolean : kindUInt64)) return false;
        }
    }
    if (position === 2) return handle(program, signature.result);
    return program.types.kind(signature.result).same(position === 0 || position === 5 ? kindUInt64 : position === 4 ? kindInt32 : kindVoid);
}

export function executorPlan(program: Program, instance: string, module: string, names: ExecutorNames, broker: BrokerPlan): ExecutorPlan | null {
    let ids = new IdList<InstanceKey>();
    for (let i: uint32 = 0; i < 11; i += 1) {
        const id = runtimeEntry(program, instance, module, names.at(i), ids);
        if (id === null || !accepts(program, id, i)) return null;
        ids.append(id);
    }
    const plan = new ExecutorPlan(program, ids);
    if (plan.portType.same(broker.endpoint) || plan.portType.same(broker.handleType)) return null;
    if (!program.input(program.at(program.instance(plan.post).signature.inputs, 0)).type.same(plan.portType)) return null;
    if (!optionalQuestion(program, plan.referencedType, plan.resumeType)) return null;
    if (!program.input(program.at(program.instance(plan.subscribe).signature.inputs, 1)).type.same(plan.endType)) return null;
    if (!program.input(program.at(program.instance(plan.microtask).signature.inputs, 0)).type.same(plan.endType)) return null;
    return plan;
}
