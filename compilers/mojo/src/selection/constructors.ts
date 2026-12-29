import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { AggregateConstant, type Constant } from "@core/storage/constant";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { is, type mut, type uint32 } from "@platform/core";
import type { Place } from "@core/storage/place";
import { rowAt } from "@platform/list";
import { kindArray } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import { Begin } from "@core/operations/build";
import type { Layout } from "../layout/layout.js";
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
    private fieldwise: Uint32Vector;

    constructor(program: Program, order: OutputOrder, layout: Layout) {
        const count = program.instances();
        this.types = zeros(count);
        this.numbers = zeros(count);
        this.heads = zeros(program.types.count());
        this.rest = zeros(count);
        this.counts = zeros(program.types.count());
        this.fieldwise = zeros(program.types.count());
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!order.selection.index.body(position)) {
                continue;
            }
            const instance = program.instance(new Id<InstanceKey>(position));
            const object = instance.form.receiver;
            if (object === null) {
                continue;
            }
            const type = instance.code.body.slot(object).type.position;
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
        // A verified copy can assemble an instance without calling a source initializer.
        for (let i: uint32 = 0; i < order.bodies.count(); i += 1) {
            const body = order.bodies.at(i);
            const code = layout.bodies.code(program, body);
            const receiver = layout.bodies.form(program, body).receiver;
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const operation = code.body.row(id).operation;
                if (is<Begin>(operation) && (receiver === null || !receiver.same(operation.result))) {
                    this.fieldwise.replace(operation.type.position, 1);
                }
            }
        }
        for (let position: uint32 = 0; position < program.values(); position += 1) {
            const constant = program.value(new Id<Constant>(position));
            if (is<AggregateConstant>(constant)) {
                this.fieldwise.replace(constant.type.position, 1);
            }
        }
        if (order.selection.kernels.devices.count() !== 0) {
            this.deviceValues(program, order, layout);
        }
    }

    // A projection already has its result type. Generate fieldwise construction for
    // those device values and their children even when the class has source initializers.
    private deviceValues(this: mut<Constructors>, program: Program, order: OutputOrder, layout: Layout): void {
        let visited = zeros(program.instances() + program.closures());
        let seen = zeros(program.types.count());
        for (let i: uint32 = 0; i < order.selection.kernels.devices.count(); i += 1) {
            const device = order.selection.kernels.devices.at(i).position;
            const body = rowAt(program.kernels.devices, device).body;
            if (visited.at(body) !== 0) {
                continue;
            }
            visited.replace(body, 1);
            const code = layout.bodies.code(program, body);
            for (let j: uint32 = 0; j < code.body.placeCount(); j += 1) {
                const place = code.body.place(new Id<Place>(j));
                if (place.steps.count !== 0) {
                    this.deviceValue(program, place.type, seen);
                }
            }
        }
    }

    private deviceValue(this: mut<Constructors>, program: Program, type: TypeId, seen: mut<Uint32Vector>): void {
        if (seen.at(type.position) !== 0) {
            return;
        }
        seen.replace(type.position, 1);
        if (program.types.kind(type).same(kindArray)) {
            const size = program.types.size(program.types.extent(type));
            if (size !== null && size !== 0) {
                this.deviceValue(program, program.types.argument(type, 0), seen);
            }
            return;
        }
        const layout = program.classLayout(type);
        if (layout !== null && (layout.form.external !== null || layout.form.encoded)) {
            return;
        }
        const fields = program.fieldsOf(type);
        if (fields !== null) {
            this.fieldwise.replace(type.position, 1);
            for (let i: uint32 = 0; i < fields.count; i += 1) {
                this.deviceValue(program, program.field(program.at(fields, i)).type, seen);
            }
        }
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
        return count === 0 || this.fieldwise.at(type.position) === 0 ? null : count;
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
