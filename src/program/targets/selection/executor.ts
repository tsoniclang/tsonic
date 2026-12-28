// Part 24 §2. The owner loop is called by the generated driver.
import { IdList } from "../../../base/identity/list.js";
import type { InstanceId, InstanceKey } from "../../../core/storage/key.js";
import { type ImplicitlyCopyable, move, type uint32 } from "../../../platform/core.js";
import { action, liveQuestion } from "../../../signatures/inputs/runtime.js";
import { kindBoolean, kindCallable, kindError, kindInt32, kindUInt64, kindVoid } from "../../../types/domains/domains.js";
import type { Types } from "../../../types/formation/formation.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import { type BrokerPlan, handle, runtimeEntry } from "./wait.js";

export class ExecutorNames {
    enter: string;
    stop: string;
    port: string;
    post: string;
    run: string;

    constructor() {
        this.enter = "";
        this.stop = "";
        this.port = "";
        this.post = "";
        this.run = "";
    }

    at(index: uint32): string {
        if (index === 0) return this.enter;
        if (index === 1) return this.stop;
        if (index === 2) return this.port;
        return index === 3 ? this.post : this.run;
    }
}

export class ExecutorPlan implements ImplicitlyCopyable {
    readonly enter: InstanceId;
    readonly stop: InstanceId;
    readonly port: InstanceId;
    readonly post: InstanceId;
    readonly run: InstanceId;
    readonly resumeType: TypeId;
    readonly endType: TypeId;
    readonly offerType: TypeId;
    readonly portType: TypeId;

    constructor(program: Program, ids: IdList<InstanceKey>) {
        this.enter = ids.at(0);
        this.stop = ids.at(1);
        this.port = ids.at(2);
        this.post = ids.at(3);
        this.run = ids.at(4);
        const inputs = program.instance(this.enter).signature.inputs;
        this.resumeType = program.input(program.at(inputs, 0)).type;
        this.endType = program.input(program.at(inputs, 1)).type;
        this.offerType = program.input(program.at(program.instance(this.run).signature.inputs, 0)).type;
        this.portType = program.instance(this.port).signature.result;
    }
}

function offer(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindCallable) || types.parameterCount(type) !== 2) return false;
    const result = types.resultBinding(type);
    return result.access.value() && result.count() === 0 && types.kind(types.resultType(type)).same(kindBoolean)
        && types.parameterAccess(type, 0).read() && types.kind(types.parameterType(type, 0)).same(kindError)
        && types.parameterAccess(type, 1).read() && types.kind(types.parameterType(type, 1)).same(kindBoolean);
}

function accepts(program: Program, id: InstanceId, position: uint32): boolean {
    const signature = program.instance(id).signature;
    const count: uint32 = position === 0 ? 4 : position === 2 ? 0 : position === 3 ? 2 : 1;
    if (signature.inputs.count !== count) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const input = program.input(program.at(signature.inputs, slot));
        const type = input.type;
        if (program.types.open(type)) return false;
        if (position === 0 && slot < 2) {
            if (!input.content.owned() || !(slot === 0 ? liveQuestion(program.types, type) : action(program.types, type))) return false;
        } else if (position === 4) {
            if (!input.content.owned() || !offer(program.types, type)) return false;
        } else {
            if (!input.content.read()) return false;
            if (position === 3 && slot === 0) continue;
            if (!program.types.kind(type).same(position === 0 ? kindBoolean : kindUInt64)) return false;
        }
    }
    if (position === 2) return handle(program, signature.result);
    return program.types.kind(signature.result).same(position === 0 ? kindUInt64 : position === 4 ? kindInt32 : kindVoid);
}

export function executorPlan(program: Program, instance: string, module: string, names: ExecutorNames, broker: BrokerPlan): ExecutorPlan | null {
    let ids = new IdList<InstanceKey>();
    for (let i: uint32 = 0; i < 5; i += 1) {
        const id = runtimeEntry(program, instance, module, names.at(i), ids);
        if (id === null || !accepts(program, id, i)) return null;
        ids.append(id);
    }
    const plan = new ExecutorPlan(program, ids);
    if (plan.portType.same(broker.endpoint) || plan.portType.same(broker.handleType)) return null;
    if (!program.input(program.at(program.instance(plan.post).signature.inputs, 0)).type.same(plan.portType)) return null;
    return plan;
}
