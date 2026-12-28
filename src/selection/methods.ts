// §36. One receiver binding in the declaring struct for an ordinary
// method. A function requested by another ABI keeps its module binding.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { DeliveryKey, InstanceId, InstanceKey } from "@core/storage/key";
import { Cleanup } from "@core/storage/layout";
import { is, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt } from "@platform/list";
import { startsAt } from "@platform/strings";
import { attrCname } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldName, fieldRun } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import type { ElementCalls } from "./elements.js";
import type { OutputOrder } from "./exports.js";
import type { HostInstances } from "./kernels.js";
import type { OutputStructs } from "./structs.js";
import { TakenNames } from "./taken.js";

function separate(program: Program): Uint32Vector {
    let blocked = zeros(program.instances());
    for (let i: uint32 = 0; i < program.values(); i += 1) {
        const value = program.value(new Id<Constant>(i));
        if (is<CallableConstant>(value) && is<Id<InstanceKey>>(value.target)) blocked.replace(value.target.position, 1);
    }
    for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
        const functions = program.delivery(new Id<DeliveryKey>(i)).functions;
        for (let k: uint32 = 0; k < functions.count; k += 1) blocked.replace(program.at(functions, k).position, 1);
    }
    return move(blocked);
}

function subject(program: Program, layout: Layout, id: InstanceId, structs: OutputStructs): TypeId | null {
    const instance = program.instance(id);
    const owner = instance.application.owner;
    if (owner === null || instance.form.receiver !== null || instance.form.waits || instance.form.yields) return null;
    if (!instance.signature.receiver || instance.signature.inputs.count === 0 || !structs.uses(owner)) return null;
    const origin = program.classLayout(owner);
    if (origin === null || origin.form.external !== null || program.attributes.find(instance.origin, attrCname) !== null) return null;
    const module = structs.at(owner).module;
    if (module === null || !module.same(instance.module) || layout.reads(owner) || layout.changes(owner)) return null;
    const cleanup = program.cleanup(owner);
    if (is<Cleanup>(cleanup) && cleanup.hook !== null && cleanup.hook.same(id)) return null;
    const input = program.input(program.at(instance.signature.inputs, 0));
    if (!input.type.same(owner) || input.content.owned()) return null;
    if (input.content.read() && (layout.loans.cell(owner) || layout.loans.keeps(owner))) return null;
    if (startsAt(instance.name, 0, "__")) return null;
    return owner;
}

export class Methods {
    private heads: Uint32Vector;
    private next: Uint32Vector;
    private names: List<string | null>;

    constructor(program: Program, order: OutputOrder, layout: Layout, structs: OutputStructs, variants: HostInstances, elements: ElementCalls) {
        this.heads = zeros(program.types.count());
        this.next = zeros(program.instances());
        this.names = createList<string | null>();
        const blocked = separate(program);
        let names = new TakenNames();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const eligible = order.selection.index.body(i) && blocked.at(i) === 0 && !order.selection.index.entry(id)
                && !program.kernels.deviceOnly(i) && variants.at(i, 0) === null && elements.at(id, 0) === null;
            const type = eligible ? subject(program, layout, id, structs) : null;
            if (type === null) {
                appendRow<string | null>(this.names, null);
                continue;
            }
            const group = type.position;
            if (this.heads.at(group) === 0) {
                names.take(group, "release");
                names.take(group, "copy");
                names.take(group, "Error");
                const count = fieldRun(program, type).count;
                for (let k: uint32 = 0; k < count; k += 1) names.take(group, fieldName(program, type, fieldAt(program, type, k).name));
            }
            this.next.replace(i, this.heads.at(group));
            this.heads.replace(group, i + 1);
            appendRow<string | null>(this.names, names.free(group, program.instance(id).name));
        }
    }

    name(id: InstanceId): string | null { return rowAt(this.names, id.position); }
    first(type: TypeId): uint32 { return this.heads.at(type.position); }
    after(i: uint32): uint32 { return this.next.at(i - 1); }
}
