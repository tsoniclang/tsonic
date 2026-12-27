import { optionalPayload } from "@program/types/type-contents";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type Kind, kindAbsence, kindBoolean, kindCallable, kindEntry, kindIndex, kindInterface, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

// Mojo gets the value itself of such a type, and nobody sees an address of it.
export function scalar(kind: Kind): boolean { return kind.numeric() || kind.same(kindBoolean) || kind.same(kindIndex) || kind.same(kindEntry); }

// A number that says which function or class it is, and its object. Mojo copies both, and the plan says who releases the object.
export function dispatched(kind: Kind): boolean { return kind.same(kindCallable) || kind.same(kindInterface); }

export function absence(program: Program, type: TypeId): boolean { return program.types.kind(type).same(kindAbsence); }

// The arm beside `null` if there is only one. Such a union is an `Optional` of Mojo, and every other one has a tag.
export function onlyArm(program: Program, type: TypeId): TypeId | null {
    return optionalPayload(program, type);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion) && onlyArm(program, type) === null;
}

// The tag of an arm is the same in every union of the program. Zero is absence.
export function armTag(program: Program, arm: TypeId): uint32 { return absence(program, arm) ? 0 : arm.position + 1; }

// Whether the bits of the union are its whole value: every arm is a number, a truth value or `null`.
export function scalarUnion(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) return false;
    for (let position: uint32 = 0; position < program.types.memberCount(type); position += 1) {
        const arm = program.types.member(type, position);
        if (!absence(program, arm) && !scalar(program.types.kind(arm))) return false;
    }
    return true;
}
