import type { Selection } from "@program/targets/publication/select";
import { propagate } from "./flow/writes.js";
import type { Generics } from "../layout/generic/classes.js";
import type { Routines } from "../layout/generic/routines.js";
import { Cleanup } from "@core/storage/layout";
import { AggregateConstant } from "@core/storage/constant";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Layout } from "../layout/layout.js";
import { kindArray } from "@types/domains/domains";
import { type Order, orderOf } from "./flow/order.js";
import { ConstructorBody, Host, Device, type SelectedBody } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// The functions that make an object. Each is an `__init__` of the struct and no function of a module. All applications of a
// class have the constructors of its declaration.
export class Constructors {
    // By instance: one more than the type of its object, or zero.
    private types: Uint32Vector;
    // By the instance that is written: which constructor of its struct it is.
    private numbers: Uint32Vector;
    // By struct one more than its first constructor, and by instance one more than the next one of the same struct.
    private heads: Uint32Vector;
    private rest: Uint32Vector;
    // By struct how many it has, and one if it is assembled from fields.
    private counts: Uint32Vector;
    private readonly generics: borrow<Generics, layout>;
    private readonly routines: borrow<Routines, layout>;

    constructor(program: Program, layout: Layout, records: RecordUses) {
        const count = program.instances();
        this.generics = layout.generics;
        this.routines = layout.routines;
        this.types = zeros(count);
        this.numbers = zeros(count);
        this.heads = zeros(program.types.count());
        this.rest = zeros(count);
        let counts = zeros(program.types.count());
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!layout.selected.facts.index.body(position)) {
                continue;
            }
            const selected = layout.selected.body(position, new Host());
            const form = selected.form;
            if (!is<ConstructorBody>(form)) {
                continue;
            }
            const type = selected.binding(form.receiver).type;
            this.types.replace(position, type.position + 1);
            if (layout.routines.first(position) === position) {
                const first = layout.generics.first(type).position;
                const number = counts.at(first);
                this.numbers.replace(position, number);
                counts.replace(first, number + 1);
            }
        }
        for (let position = count; position > 0; position -= 1) {
            const type = this.types.at(position - 1);
            if (type === 0 || layout.routines.first(position - 1) !== position - 1) {
                continue;
            }
            const first = layout.generics.first(new Id<TypeRow>(type - 1)).position;
            const next = this.heads.at(first);
            this.rest.replace(position - 1, next);
            this.heads.replace(first, position);
        }
        for (let i: uint32 = 0; i < counts.count(); i += 1) {
            if (!records.builds(new Id<TypeRow>(i))) {
                counts.replace(i, 0);
            }
        }
        this.counts = move(counts);
    }

    // The type of the object that the function makes, or null if it is no constructor.
    type(id: InstanceId): TypeId | null {
        const type = this.types.at(id.position);
        return type === 0 ? null : new Id<TypeRow>(type - 1);
    }

    // Zero for the first constructor of a type. Every further one has an input that names it.
    number(id: InstanceId): uint32 {
        return this.numbers.at(this.routines.first(id.position));
    }
    // The number of one more `__init__` that takes every field: constants and copies.
    whole(type: TypeId): uint32 | null {
        const count = this.counts.at(this.generics.first(type).position);
        return count === 0 ? null : count;
    }
    first(type: TypeId): InstanceId | null {
        return constructorAt(this.heads.at(this.generics.first(type).position));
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
    // By struct.
    private made: Uint32Vector;
    private taken: Uint32Vector;
    private readonly generics: borrow<Generics, layout>;

    constructor(program: Program, layout: Layout) {
        const selection: borrow<Selection> = layout.selected;
        this.generics = layout.generics;
        const count = selection.facts.bodies.count + selection.facts.kernels.additionalHosts();
        this.rows = createList<Order>();
        this.hosts = zeros(count);
        this.devices = zeros(selection.facts.kernels.devices.count());
        this.made = zeros(program.types.count());
        this.taken = zeros(program.types.count());
        for (let i: uint32 = 0; i < selection.facts.index.constantCount(); i += 1) {
            const constant = program.value(selection.facts.index.constantAt(i));
            if (is<AggregateConstant>(constant)) {
                this.make(constant.type);
            }
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (i < selection.facts.bodies.count && !selection.facts.index.body(i)) {
                continue;
            }
            const first = i < selection.facts.bodies.count ? layout.routines.first(i) : i;
            if (first !== i) {
                continue;
            }
            this.hosts.replace(i, rowCount(this.rows));
            this.collect(program, layout.body(i));
        }
        propagate(layout, this.hosts, this.rows);
        for (let i: uint32 = 0; i < selection.facts.kernels.devices.count(); i += 1) {
            this.devices.replace(i, rowCount(this.rows));
            this.collect(program, selection.body(i, new Device()));
        }
    }

    private make(this: mut<RecordUses>, type: TypeId): void {
        this.made.replace(this.generics.first(type).position, 1);
    }

    private collect(this: mut<RecordUses>, program: Program, body: SelectedBody): void {
        let walk = orderOf(body);
        for (let i: uint32 = 0; i < walk.assemblies.count(); i += 1) {
            this.make(new Id<TypeRow>(walk.assemblies.at(i)));
        }
        if (is<Host>(body.domain)) {
            for (let i: uint32 = 0; i < walk.transfers.count(); i += 1) {
                const moved = new Id<TypeRow>(walk.transfers.at(i));
                this.taken.replace(this.generics.first(moved).position, 1);
            }
            const form = body.form;
            if (is<ConstructorBody>(form)) {
                const type = body.binding(form.receiver).type;
                if (hooked(program, this.generics.first(type))) {
                    this.make(type);
                }
            }
            if (!body.canSuspend) {
                for (let i: uint32 = 0; i < walk.moves.count(); i += 1) {
                    const binding = rowAt(body.bindings, walk.moves.at(i));
                    if (binding.storage.partial && binding.mode.owned()) {
                        this.taken.replace(this.generics.first(binding.type).position, 1);
                        if (hooked(program, this.generics.first(binding.type))) {
                            this.make(binding.type);
                        }
                    }
                }
            }
        } else {
            for (let i: uint32 = 0; i < walk.zeros.count(); i += 1) {
                deviceZero(program, this.generics, this.made, new Id<TypeRow>(walk.zeros.at(i)));
            }
        }
        appendRow(this.rows, move(walk));
    }

    order(body: SelectedBody): borrow<Order, this> {
        const position = is<Host>(body.domain) ? this.hosts.at(body.number) : this.devices.at(body.number);
        return rowAt(this.rows, position);
    }

    builds(type: TypeId): boolean {
        return this.made.at(this.generics.first(type).position) !== 0;
    }

    opens(type: TypeId): boolean {
        return this.taken.at(this.generics.first(type).position) !== 0;
    }
}

// The first application of a class stands for its declaration, and the hook is one for all.
function hooked(program: Program, type: TypeId): boolean {
    return is<Cleanup>(program.cleanup(type));
}

// The zero of a Plain device element is made from the zeros of its fields.
function deviceZero(program: Program, generics: Generics, made: mut<Uint32Vector>, type: TypeId): void {
    if (program.types.kind(type).same(kindArray)) {
        deviceZero(program, generics, made, program.types.argument(type, 0));
        return;
    }
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return;
    }
    made.replace(generics.first(type).position, 1);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        deviceZero(program, generics, made, program.field(program.at(fields, i)).type);
    }
}
