import { optionalPayload } from "@program/types/type-contents";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import {
    type Kind,
    kindAbsence,
    kindArray,
    kindRecord,
    kindBoolean,
    kindChar,
    kindCallable,
    kindInterface,
    kindList,
    kindUInt32,
    kindUnion,
} from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

// Mojo gets the value itself of such a type, and nobody sees an address of it.
export function scalar(kind: Kind): boolean {
    return kind.numeric() || kind.same(kindChar) || kind.same(kindBoolean);
}

// A number that says which function or class it is, and its object. Mojo copies both, and the plan says who releases the object.
export function dispatched(kind: Kind): boolean {
    return kind.same(kindCallable) || kind.same(kindInterface);
}

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

// The arm beside `null` if there is only one. Such a union is an `Optional` of Mojo, and every other one has a tag.
export function onlyArm(program: Program, type: TypeId): TypeId | null {
    return optionalPayload(program, type);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion) && onlyArm(program, type) === null;
}

// A type without a declaration of its own. Its struct takes the parameters of its alias, or the variables in it.
export function shaped(program: Program, type: TypeId): boolean {
    return tagged(program, type) || program.types.kind(type).same(kindRecord);
}

// Whether the bits of the union are its whole value: every arm is a scalar or `null`.
export function scalarUnion(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) {
        return false;
    }
    for (let position: uint32 = 0; position < program.types.memberCount(type); position += 1) {
        const arm = program.types.member(type, position);
        if (!absence(program, arm) && !scalar(program.types.kind(arm))) {
            return false;
        }
    }
    return true;
}

// An alternative selected by its Mojo type must differ from every other alternative in this union.
export function wrappedArm(program: Program, union: TypeId, arm: TypeId): boolean {
    const kind = program.types.kind(arm);
    if (!kind.same(kindChar)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.memberCount(union); i += 1) {
        const other = program.types.member(union, i);
        if (other.same(arm)) {
            continue;
        }
        const next = program.types.kind(other);
        if (next.same(kind)) {
            return true;
        }
        if (next.same(kindUInt32)) {
            return true;
        }
    }
    return false;
}

// The type of the values in a container of the runtime, or null.
export function insideOf(program: Program, type: TypeId): TypeId | null {
    const arm = onlyArm(program, type);
    if (arm !== null) {
        return arm;
    }
    const kind = program.types.kind(type);
    return kind.same(kindList) || kind.same(kindArray) ? program.types.argument(type, 0) : null;
}
