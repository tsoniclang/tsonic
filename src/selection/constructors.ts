import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { Begin } from "@core/operations/build";
import { AggregateConstant, type Constant } from "@core/storage/constant";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { OperationRow } from "@core/operations/operation";
import { isResult, type SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// A constructor begins the object that it gives.
export function constructed(body: Body): SlotId | null {
    const allOperations = body.rows.operations.count();
    for (let position: uint32 = 0; position < allOperations; position += 1) {
        const operation = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Begin>(operation) && isResult(body.rows.slots.at(operation.result))) return operation.result;
    }
    return null;
}

// The functions that make an object. Each is an `__init__` of the struct and no function of a module.
export class Constructors {
    // By instance: one more than the type of its object, or zero, and which constructor of this type it is.
    private types: Uint32Vector;
    private numbers: Uint32Vector;
    // By type one more than its first constructor, and by instance one more than the next one of the same type.
    private heads: Uint32Vector;
    private rest: Uint32Vector;
    // By type how many it has, and one if the program has a constant of it.
    private counts: Uint32Vector;
    private constants: Uint32Vector;

    constructor(program: Program, reach: Reach) {
        const count = program.rows.instances.count();
        this.types = zeros(count);
        this.numbers = zeros(count);
        this.heads = zeros(program.types.count());
        this.rest = zeros(count);
        this.counts = zeros(program.types.count());
        this.constants = zeros(program.types.count());
        for (let position: uint32 = 0; position < count; position += 1) {
            if (reach.instances.at(position) === 0) continue;
            const code: borrow<Verified> = program.rows.instances.at(new Id<InstanceKey>(position)).code;
            const body: borrow<Body> = code.body;
            const object = constructed(body);
            if (object === null) continue;
            const type = body.rows.slots.at(object).type.position;
            this.types.replace(position, type + 1);
            const number = this.counts.at(type);
            this.numbers.replace(position, number);
            this.counts.replace(type, number + 1);
        }
        for (let position = count; position > 0; position -= 1) {
            const type = this.types.at(position - 1);
            if (type === 0) continue;
            const next = this.heads.at(type - 1);
            this.rest.replace(position - 1, next);
            this.heads.replace(type - 1, position);
        }
        for (let position: uint32 = 0; position < program.rows.constants.count(); position += 1) {
            const constant = program.rows.constants.at(new Id<Constant>(position));
            if (is<AggregateConstant>(constant)) this.constants.replace(constant.type.position, 1);
        }
    }

    // The type of the object that the function makes, or null if it is no constructor.
    type(id: InstanceId): TypeId | null {
        const type = this.types.at(id.position);
        return type === 0 ? null : new Id<TypeRow>(type - 1);
    }

    // Zero for the first constructor of a type. Every further one has an input that names it.
    number(id: InstanceId): uint32 { return this.numbers.at(id.position); }
    // The number of one more `__init__` that takes every field: constants of a type whose own constructors do something else.
    whole(type: TypeId): uint32 | null {
        const count = this.counts.at(type.position);
        return count === 0 || this.constants.at(type.position) === 0 ? null : count;
    }
    first(type: TypeId): InstanceId | null { return constructorAt(this.heads.at(type.position)); }
    after(id: InstanceId): InstanceId | null { return constructorAt(this.rest.at(id.position)); }
}

function constructorAt(link: uint32): InstanceId | null { return link === 0 ? null : new Id<InstanceKey>(link - 1); }
