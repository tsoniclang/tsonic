import { Graph } from "@base/order/graph";
import type { Releasing } from "@program/targets/releasing";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Call } from "@core/operations/call";
import { cloneOf, MachineTarget } from "@core/operations/machine";
import { Begin } from "@core/operations/build";
import { AggregateConstant, CallableConstant, type Constant } from "@core/storage/constant";
import type { DeliveryId, DeliveryKey, InstanceId, InstanceKey } from "@core/storage/key";
import { Cleanup } from "@core/storage/layout";
import { is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { TypeId } from "@types/rows/type-rows";
import type { ObjectInputs } from "./loans/forms.js";
import { concat, decimal } from "../platform/format.js";

function reserved(name: string): boolean {
    return (
        name === "then" ||
        name === "constructor" ||
        name === "__proto__" ||
        name === "prototype" ||
        name === "release" ||
        name === "step" ||
        name === "toString" ||
        name === "valueOf" ||
        name === "toJSON" ||
        name === "toLocaleString" ||
        name === "hasOwnProperty" ||
        name === "isPrototypeOf" ||
        name === "propertyIsEnumerable" ||
        name === "__defineGetter__" ||
        name === "__defineSetter__" ||
        name === "__lookupGetter__" ||
        name === "__lookupSetter__"
    );
}

// A class binding is its selected constructor. Lists of methods are private to
// that binding. A callable, hook or adapter that needs a free function keeps it.
export class Classes {
    private constructors: Uint32Vector;
    private deliveries: Uint32Vector;
    private heads: Uint32Vector;
    private next: Uint32Vector;
    private suffix: Uint32Vector;

    constructor(program: Program, selected: Selection, inputs: ObjectInputs, releasing: Releasing) {
        const count = program.instances();
        this.constructors = zeros(program.types.count());
        this.deliveries = zeros(program.types.count());
        this.heads = zeros(program.types.count());
        this.next = zeros(count);
        this.suffix = zeros(count);
        let plain = zeros(program.types.count());
        let free = zeros(count);
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const demand = rowAt(selected.demand, i);
            const subject = demand.subject;
            if (demand.reason === "Link" && is<Id<InstanceKey>>(subject)) {
                free.replace(subject.position, 1);
            }
        }
        for (let i: uint32 = 0; i < program.values(); i += 1) {
            const id = new Id<Constant>(i);
            if (!selected.index.constant(id)) {
                continue;
            }
            const value = program.value(id);
            if (is<AggregateConstant>(value)) {
                plain.replace(value.type.position, 1);
            }
            if (is<CallableConstant>(value) && is<Id<InstanceKey>>(value.target)) {
                free.replace(value.target.position, 1);
            }
        }
        for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
            if (!selected.index.body(i)) {
                continue;
            }
            const receiver = selected.bodies.form(program, i).receiver;
            const code = selected.bodies.code(program, i);
            for (let op = code.nextReached(0); op !== null; op = code.nextReached(op.position + 1)) {
                const row = code.body.row(op).operation;
                if (is<Call>(row)) {
                    const target = selected.index.target(i, op, row);
                    if (is<MachineTarget>(target)) {
                        const clone = cloneOf(target.operation);
                        if (clone !== null) {
                            free.replace(clone.position, 1);
                        }
                    }
                    continue;
                }
                if (!is<Begin>(row)) {
                    continue;
                }
                const type = row.type;
                if (receiver === null || !receiver.same(row.result) || this.constructors.at(type.position) !== 0) {
                    plain.replace(type.position, 1);
                    continue;
                }
                const shown = program.classLayout(type);
                if (shown === null || shown.form.category !== null || selected.outside.crosses(type)) {
                    continue;
                }
                for (let k: uint32 = 0; k < shown.fields.count; k += 1) {
                    if (program.field(program.at(shown.fields, k)).name === "constructor") {
                        plain.replace(type.position, 1);
                    }
                }
                this.constructors.replace(type.position, i + 1);
            }
        }
        for (let i: uint32 = 0; i < plain.count(); i += 1) {
            if (plain.at(i) !== 0) {
                this.constructors.replace(i, 0);
            }
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (!selected.index.body(i) || free.at(i) !== 0) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const row = program.instance(id);
            const owner = row.application.owner;
            if (owner === null || !row.signature.receiver || selected.index.entry(id) || reserved(row.name)) {
                continue;
            }
            const made = this.maker(owner);
            if (made === null || !program.instance(made).module.same(row.module)) {
                continue;
            }
            const input = program.input(program.at(row.signature.inputs, 0));
            if (
                !input.type.same(owner) ||
                input.content.owned() ||
                (input.content.mutable() && !inputs.at(program, id, 0))
            ) {
                continue;
            }
            const cleanup = program.cleanup(owner);
            if (is<Cleanup>(cleanup) && cleanup.hook !== null && cleanup.hook.same(id)) {
                continue;
            }
            this.add(program, owner, id);
        }
        this.interfaces(program, selected, releasing);
    }

    // One method may implement several interfaces. A table requires the
    // explicit receiver convention for every body that appears in it.
    private interfaces(this: mut<Classes>, program: Program, selected: Selection, releasing: Releasing): void {
        const base = program.types.count();
        let connected = new Graph(base + program.instances());
        let table = zeros(connected.count());
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const use = rowAt(selected.demand, i);
            const delivery = use.subject;
            if (use.reason !== "Owned" || !is<Id<DeliveryKey>>(delivery)) {
                continue;
            }
            const owned = program.delivery(delivery);
            if (releasing.has(owned.concrete)) {
                table.replace(owned.seen.position, 1);
            }
        }
        for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            if (!selected.index.delivery(id)) {
                continue;
            }
            const row = program.delivery(id);
            const seen = row.seen;
            const index = seen.position;
            const prior = this.delivery(seen);
            if (prior === null) {
                this.deliveries.replace(index, i + 1);
            }
            if (selected.outside.crosses(seen)) {
                table.replace(index, 1);
            }
            for (let k: uint32 = 0; k < row.functions.count; k += 1) {
                const member = program.at(row.functions, k);
                const signature = program.instance(member).signature;
                const receiver = program.input(program.at(signature.inputs, 0));
                if (receiver.content.mutable() || !signature.receiver) {
                    table.replace(index, 1);
                }
                // A single free body is callable without another module link.
                if (!this.method(member.position) && program.modules() !== 1) {
                    table.replace(index, 1);
                }
                if (prior !== null) {
                    const other = program.at(program.delivery(prior).functions, k);
                    if (
                        !this.method(other.position) ||
                        !this.method(member.position) ||
                        this.name(program, other) !== this.name(program, member)
                    ) {
                        table.replace(index, 1);
                    }
                }
                connected.connect(index, base + member.position);
                connected.connect(base + member.position, index);
            }
        }
        connected.spread(table);
        for (let i: uint32 = 0; i < base; i += 1) {
            if (table.at(i) !== 0) {
                this.deliveries.replace(i, 0);
            }
            let cursor = this.heads.at(i);
            let previous: uint32 = 0;
            while (cursor !== 0) {
                const next = this.after(cursor);
                if (table.at(base + cursor - 1) === 0) {
                    previous = cursor;
                } else {
                    this.suffix.replace(cursor - 1, 0);
                    if (previous === 0) {
                        this.heads.replace(i, next);
                    } else {
                        this.next.replace(previous - 1, next);
                    }
                }
                cursor = next;
            }
        }
    }

    delivery(type: TypeId): DeliveryId | null {
        const code = this.deliveries.at(type.position);
        return code === 0 ? null : new Id<DeliveryKey>(code - 1);
    }

    maker(type: TypeId): InstanceId | null {
        const code = this.constructors.at(type.position);
        return code === 0 ? null : new Id<InstanceKey>(code - 1);
    }

    constructs(program: Program, id: InstanceId): boolean {
        const row = program.instance(id);
        return row.form.receiver !== null && this.constructors.at(row.signature.result.position) === id.position + 1;
    }

    first(type: TypeId): uint32 {
        return this.heads.at(type.position);
    }
    after(cursor: uint32): uint32 {
        return this.next.at(cursor - 1);
    }
    method(body: uint32): boolean {
        return body < this.suffix.count() && this.suffix.at(body) !== 0;
    }

    name(program: Program, id: InstanceId): string {
        const name = program.instance(id).name;
        const number = this.suffix.at(id.position);
        return number <= 1 ? name : concat(concat(name, "_"), decimal(number - 1));
    }

    private taken(program: Program, owner: TypeId, name: string): boolean {
        const row = program.classLayout(owner);
        if (row === null) {
            return true;
        }
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            const field = program.field(program.at(row.fields, i));
            if (field.name === name) {
                return true;
            }
        }
        for (let cursor = this.first(owner); cursor !== 0; cursor = this.after(cursor)) {
            if (this.name(program, new Id<InstanceKey>(cursor - 1)) === name) {
                return true;
            }
        }
        return false;
    }

    private add(this: mut<Classes>, program: Program, owner: TypeId, id: InstanceId): void {
        const row = program.classLayout(owner);
        if (row === null) {
            return;
        }
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            if (program.field(program.at(row.fields, i)).content.mutable()) {
                return;
            }
        }
        this.suffix.replace(id.position, 1);
        while (this.taken(program, owner, this.name(program, id))) {
            const next = this.suffix.at(id.position) + 1;
            this.suffix.replace(id.position, next);
        }
        this.next.replace(id.position, this.heads.at(owner.position));
        this.heads.replace(owner.position, id.position + 1);
    }
}
