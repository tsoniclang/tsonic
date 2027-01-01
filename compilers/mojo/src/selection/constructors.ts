import { ValueUses } from "../layout/exposure.js";
import type { Representatives } from "@program/targets/definitions";
import type { Families } from "../layout/definitions.js";
import { Cleanup } from "@core/storage/layout";
import { AggregateConstant } from "@core/storage/constant";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Selection } from "@program/targets/publication/select";
import { kindArray } from "@types/domains/domains";
import { type Order, orderOf } from "./order.js";
import { ConstructorBody, Host, Device, type SelectedBody } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// The functions that make an object. Each is an `__init__` of the struct and no function of a module.
export class Constructors {
    // By instance: one more than the type of its object, or zero, and which constructor of this type it is.
    private types: Uint32Vector;
    private numbers: Uint32Vector;
    // By type one more than its first constructor, and by instance one more than the next one of the same type.
    private heads: Uint32Vector;
    private rest: Uint32Vector;
    // By type how many it has, and one if it is assembled from fields.
    private counts: Uint32Vector;

    constructor(program: Program, order: OutputOrder) {
        const count = program.instances();
        this.types = zeros(count);
        this.numbers = zeros(count);
        this.heads = zeros(program.types.count());
        this.rest = zeros(count);
        this.counts = zeros(program.types.count());
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!order.selection.facts.index.body(position)) {
                continue;
            }
            const selected = order.selection.body(position, new Host());
            const form = selected.form;
            if (!is<ConstructorBody>(form)) {
                continue;
            }
            const type = selected.binding(form.receiver).type.position;
            this.types.replace(position, type + 1);
            const number = this.counts.at(type);
            this.numbers.replace(position, number);
            this.counts.replace(type, number + 1);
        }
        for (let position = count; position > 0; position -= 1) {
            const type = this.types.at(position - 1);
            if (type === 0) {
                continue;
            }
            const next = this.heads.at(type - 1);
            this.rest.replace(position - 1, next);
            this.heads.replace(type - 1, position);
        }
    }

    // One struct has the constructors of all its applications, and the one that takes every field. Applications with the same
    // body have one constructor.
    share(this: mut<Constructors>, families: Families, records: RecordUses): void {
        const count = this.counts.count();
        const groups: borrow<Representatives> = families.groups;
        let built = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (records.builds(new Id<TypeRow>(i))) {
                built.replace(groups.layout(new Id<TypeRow>(i)).position, 1);
            }
        }
        let counts = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            this.heads.replace(i, 0);
        }
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            const type = this.types.at(i);
            if (type === 0 || !this.alone(families, i)) {
                continue;
            }
            const first = groups.layout(new Id<TypeRow>(type - 1)).position;
            const number = counts.at(first);
            this.numbers.replace(i, number);
            counts.replace(first, number + 1);
        }
        for (let i = this.types.count(); i > 0; i -= 1) {
            const type = this.types.at(i - 1);
            if (type === 0) {
                continue;
            }
            if (!this.alone(families, i - 1)) {
                const number = this.numbers.at(groups.routine(new Id<InstanceKey>(i - 1)).position);
                this.numbers.replace(i - 1, number);
                continue;
            }
            const first = groups.layout(new Id<TypeRow>(type - 1)).position;
            const next = this.heads.at(first);
            this.rest.replace(i - 1, next);
            this.heads.replace(first, i);
        }
        let shared = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const first = groups.layout(new Id<TypeRow>(i)).position;
            shared.replace(i, built.at(first) === 0 ? 0 : counts.at(first));
        }
        this.counts = move(shared);
    }

    // Whether this body stands in the struct: the first one of a shared constructor, or one for its own application.
    private alone(families: Families, body: uint32): boolean {
        const id = new Id<InstanceKey>(body);
        return !families.member(id) || families.groups.routine(id).same(id);
    }

    // The type of the object that the function makes, or null if it is no constructor.
    type(id: InstanceId): TypeId | null {
        const type = this.types.at(id.position);
        return type === 0 ? null : new Id<TypeRow>(type - 1);
    }

    // Zero for the first constructor of a type. Every further one has an input that names it.
    number(id: InstanceId): uint32 {
        return this.numbers.at(id.position);
    }
    // The number of one more `__init__` that takes every field: constants and copies.
    whole(type: TypeId): uint32 | null {
        const count = this.counts.at(type.position);
        return count === 0 ? null : count;
    }
    first(type: TypeId): InstanceId | null {
        return constructorAt(this.heads.at(type.position));
    }
    after(id: InstanceId): InstanceId | null {
        return constructorAt(this.rest.at(id.position));
    }
}

function constructorAt(link: uint32): InstanceId | null {
    return link === 0 ? null : new Id<InstanceKey>(link - 1);
}

// Bodies in different modules can request the same member of a struct.
// Keep the source order for emission so that selecting these members costs no second walk.
export class RecordUses {
    private rows: List<Order>;
    private hosts: Uint32Vector;
    private devices: Uint32Vector;
    private made: Uint32Vector;
    uses: ValueUses;
    private taken: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        const count = selection.facts.bodies.count + selection.facts.kernels.additionalHosts();
        this.rows = createList<Order>();
        this.hosts = zeros(count);
        this.devices = zeros(selection.facts.kernels.devices.count());
        this.made = zeros(program.types.count());
        this.uses = new ValueUses();
        this.taken = zeros(program.types.count());
        for (let i: uint32 = 0; i < selection.facts.index.constantCount(); i += 1) {
            const constant = program.value(selection.facts.index.constantAt(i));
            if (is<AggregateConstant>(constant)) {
                this.made.replace(constant.type.position, 1);
            }
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (i < selection.facts.bodies.count && !selection.facts.index.body(i)) {
                continue;
            }
            this.hosts.replace(i, rowCount(this.rows));
            this.collect(program, selection.body(i, new Host()));
        }
        for (let i: uint32 = 0; i < selection.facts.kernels.devices.count(); i += 1) {
            this.devices.replace(i, rowCount(this.rows));
            this.collect(program, selection.body(i, new Device()));
        }
    }

    private collect(this: mut<RecordUses>, program: Program, body: SelectedBody): void {
        let walk = orderOf(body);
        for (let i: uint32 = 0; i < walk.assemblies.count(); i += 1) {
            this.made.replace(walk.assemblies.at(i), 1);
        }
        if (is<Host>(body.domain)) {
            for (let i: uint32 = 0; i < walk.given.count(); i += 2) {
                this.uses.given.insert(body.number, walk.given.at(i), walk.given.at(i + 1));
            }
            for (let i: uint32 = 0; i < walk.compared.count(); i += 1) {
                this.uses.formed.insert(body.number, walk.compared.at(i), 2);
            }
            for (let i: uint32 = 0; i < walk.formed.count(); i += 1) {
                this.uses.formed.insert(body.number, walk.formed.at(i), 1);
            }
            for (let i: uint32 = 0; i < walk.transfers.count(); i += 1) {
                this.taken.replace(walk.transfers.at(i), 1);
            }
            const form = body.form;
            if (is<ConstructorBody>(form)) {
                const type = body.binding(form.receiver).type;
                if (is<Cleanup>(program.cleanup(type))) {
                    this.made.replace(type.position, 1);
                }
            }
            if (!body.canSuspend) {
                for (let i: uint32 = 0; i < walk.moves.count(); i += 1) {
                    const binding = rowAt(body.bindings, walk.moves.at(i));
                    if (binding.storage.partial && binding.mode.owned()) {
                        this.taken.replace(binding.type.position, 1);
                        if (is<Cleanup>(program.cleanup(binding.type))) {
                            this.made.replace(binding.type.position, 1);
                        }
                    }
                }
            }
        } else {
            for (let i: uint32 = 0; i < walk.zeros.count(); i += 1) {
                deviceZero(program, this.made, new Id<TypeRow>(walk.zeros.at(i)));
            }
        }
        appendRow(this.rows, move(walk));
    }

    order(body: SelectedBody): borrow<Order, this> {
        const position = is<Host>(body.domain) ? this.hosts.at(body.number) : this.devices.at(body.number);
        return rowAt(this.rows, position);
    }

    builds(type: TypeId): boolean {
        return this.made.at(type.position) !== 0;
    }

    opens(type: TypeId): boolean {
        return this.taken.at(type.position) !== 0;
    }
}

// The zero of a Plain device element is made from the zeros of its fields.
function deviceZero(program: Program, made: mut<Uint32Vector>, type: TypeId): void {
    if (program.types.kind(type).same(kindArray)) {
        deviceZero(program, made, program.types.argument(type, 0));
        return;
    }
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return;
    }
    made.replace(type.position, 1);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        deviceZero(program, made, program.field(program.at(fields, i)).type);
    }
}
