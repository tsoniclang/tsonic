import { Host } from "@program/targets/control/bodies";
import type { InstanceId } from "@core/storage/key";
import { Error, type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindUnion } from "@types/domains/domains";
import { ClassType, type TypeId, Variable } from "@types/rows/type-rows";
import { type Generics, open } from "./generic.js";
import type { Layout } from "./layout.js";

// The parameters of a body, or of the fields of a class: those of the class, then the own ones of the routine.
export class Subject implements ImplicitlyCopyable {
    readonly routine: InstanceId | null;
    readonly owner: TypeId | null;
    readonly offset: uint32;
    readonly count: uint32;
    // The declared type of the receiver: get<U>(this: Map<K, U>) names the parameter V of the class as U.
    private readonly receiver: TypeId | null;

    constructor(
        routine: InstanceId | null,
        owner: TypeId | null,
        offset: uint32,
        count: uint32,
        receiver: TypeId | null,
    ) {
        this.routine = routine;
        this.owner = owner;
        this.offset = offset;
        this.count = count;
        this.receiver = receiver;
    }

    actual(program: Program, position: uint32): TypeId {
        const owner = this.owner;
        if (owner !== null && position < this.offset) {
            return program.types.argument(owner, position);
        }
        const routine = this.routine;
        if (routine === null) {
            throw new Error("The fields of a class have only the parameters of the class");
        }
        return program.at(program.instance(routine).application.actuals, position - this.offset);
    }

    // The place of a parameter of the declaration. Null for any other type.
    position(program: Program, type: TypeId): uint32 | null {
        const shape = program.types.at(type).shape;
        if (!is<Variable>(shape) || shape.asked) {
            return null;
        }
        const owner = this.owner;
        const subject = owner === null ? null : program.types.at(owner).shape;
        if (is<ClassType>(subject) && subject.declaration.same(shape.declaration)) {
            return shape.position < this.offset ? shape.position : null;
        }
        const position = this.offset + shape.position;
        return position < this.count ? (this.alias(program, position) ?? position) : null;
    }

    // The parameter of the class that this own parameter of the method stands for.
    alias(program: Program, position: uint32): uint32 | null {
        const receiver = this.receiver;
        if (receiver === null || position < this.offset) {
            return null;
        }
        for (let i: uint32 = 0; i < this.offset; i += 1) {
            const shape = program.types.at(program.types.argument(receiver, i)).shape;
            const owner = this.owner;
            const subject = owner === null ? null : program.types.at(owner).shape;
            if (
                is<Variable>(shape) &&
                shape.position === position - this.offset &&
                !(is<ClassType>(subject) && subject.declaration.same(shape.declaration))
            ) {
                return i;
            }
        }
        return null;
    }

    // Whether every own parameter stands for one of the class, so that the body has those of the class alone.
    plain(program: Program): boolean {
        for (let i = this.offset; i < this.count; i += 1) {
            if (this.alias(program, i) === null) {
                return false;
            }
        }
        return true;
    }

    // Whether the type is written with this parameter.
    names(program: Program, type: TypeId, position: uint32): boolean {
        if (!program.types.open(type)) {
            return false;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            const place = this.position(program, type);
            return place !== null && place === position;
        }
        const union = program.types.kind(type).same(kindUnion);
        const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const inside = union ? program.types.member(type, i) : program.types.argument(type, i);
            if (this.names(program, inside, position)) {
                return true;
            }
        }
        return false;
    }

    // Whether a value of the type owns a value of this one parameter.
    owns(program: Program, generics: Generics, type: TypeId, position: uint32): boolean {
        if (!program.types.open(type)) {
            return false;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            const place = this.position(program, type);
            return place !== null && place === position;
        }
        const kind = program.types.kind(type);
        const union = kind.same(kindUnion);
        if (!union && !open(kind)) {
            return false;
        }
        const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const inside = union ? program.types.member(type, i) : program.types.argument(type, i);
            if ((union || generics.stores(program, type, i)) && this.owns(program, generics, inside, position)) {
                return true;
            }
        }
        return false;
    }
}

export function routineSubject(program: Program, layout: Layout, id: InstanceId): Subject {
    const application = program.instance(id).application;
    const owner = application.owner;
    const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
    const count = offset + application.actuals.count;
    let receiver: TypeId | null = null;
    if (offset !== 0 && count !== offset && layout.demand.body(id.position)) {
        const body = layout.selected.body(id.position, new Host());
        const row = body.signature.receiver;
        const declared = row === null ? null : body.binding(row).declared;
        receiver = declared !== null && program.types.argumentCount(declared) === offset ? declared : null;
    }
    return new Subject(id, owner, offset, count, receiver);
}

export function classSubject(program: Program, type: TypeId): Subject {
    const count = program.types.argumentCount(type);
    return new Subject(null, type, count, count, null);
}
