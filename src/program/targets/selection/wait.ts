// Part 24 §2. The executor asks for all five checked operations on one set.
import { IdList } from "../../../base/identity/list.js";
import { ordinaryForm } from "../../../core/bodies/function.js";
import type { InstanceId, InstanceKey } from "../../../core/storage/key.js";
import type { ClassLayout } from "../../../core/storage/layout.js";
import { type borrow, type ImplicitlyCopyable, type uint32 } from "../../../platform/core.js";
import { categoryHandle } from "../../../source/facts.js";
import { kindInt32, kindList, kindNominal, kindShared, kindUInt64, kindVoid } from "../../../types/domains/domains.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import { runtimeFunction } from "./providers.js";

export class WaitNames implements ImplicitlyCopyable {
    readonly open: string;
    readonly change: string;
    readonly sleep: string;
    readonly wake: string;
    readonly close: string;

    constructor(open: string, change: string, sleep: string, wake: string, close: string) {
        this.open = open;
        this.change = change;
        this.sleep = sleep;
        this.wake = wake;
        this.close = close;
    }

    at(index: uint32): string {
        if (index === 0) return this.open;
        if (index === 1) return this.change;
        if (index === 2) return this.sleep;
        return index === 3 ? this.wake : this.close;
    }
}

export class WaitPlan {
    readonly set: TypeId;
    readonly open: InstanceId;
    readonly change: InstanceId;
    readonly sleep: InstanceId;
    readonly wake: InstanceId;
    readonly close: InstanceId;

    constructor(program: Program, ids: IdList<InstanceKey>) {
        this.open = ids.at(0);
        this.set = program.instance(this.open).signature.result;
        this.change = ids.at(1);
        this.sleep = ids.at(2);
        this.wake = ids.at(3);
        this.close = ids.at(4);
    }
}

function handle(program: Program, type: TypeId): boolean {
    if (program.types.open(type) || !program.types.kind(type).same(kindNominal)) return false;
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null || layout.requiresFinish) return false;
    if (layout.form.reference) return true;
    const category = layout.form.category;
    if (category !== null) return category.same(categoryHandle);
    if (layout.fields.count !== 1) return false;
    const field = program.field(program.at(layout.fields, 0));
    return field.content.owned() && field.frozen && program.types.kind(field.type).same(kindShared);
}

function accepts(program: Program, id: InstanceId, position: uint32, set: TypeId): boolean {
    const source = program.instance(id);
    if (program.kernels.deviceOnly(id.position) || !source.form.same(ordinaryForm)) return false;
    const signature = source.signature;
    if (signature.receiver || !signature.content.owned()) return false;
    const count: uint32 = position === 0 ? 0 : position === 1 ? 4 : position === 2 ? 2 : 1;
    if (signature.inputs.count !== count) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const input = program.input(program.at(signature.inputs, slot));
        if (!input.content.read()) return false;
        if (slot === 0) {
            if (!input.type.same(set)) return false;
        } else if (!program.types.kind(input.type).same(slot === 1 ? kindInt32 : kindUInt64)) return false;
    }
    if (position === 0) return handle(program, set);
    const result = signature.result;
    if (position !== 2) return program.types.kind(result).same(kindVoid);
    return program.types.kind(result).same(kindList) && program.types.kind(program.types.argument(result, 0)).same(kindUInt64);
}

export function waitPlan(program: Program, instance: string, module: string, names: WaitNames): WaitPlan | null {
    let ids = new IdList<InstanceKey>();
    for (let i: uint32 = 0; i < 5; i += 1) {
        const id = runtimeFunction(program, instance, module, names.at(i));
        if (id === null) return null;
        for (let j: uint32 = 0; j < i; j += 1) if (id.same(ids.at(j))) return null;
        ids.append(id);
        if (!accepts(program, id, i, program.instance(ids.at(0)).signature.result)) return null;
    }
    return new WaitPlan(program, ids);
}
