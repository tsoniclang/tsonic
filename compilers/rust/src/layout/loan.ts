import type { uint32 } from "@platform/core";
import { type PassingMode, type TypeId, mutablePassing, ownedPassing, readPassing } from "@types/rows/type-rows";
import type { ResultMode } from "@types/rows/origins";
import { absence } from "./union.js";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindBoolean, kindChar, kindSlice, kindUnion } from "@types/domains/domains";

// The way a callable value hands over its result.
export function resultPassing(access: ResultMode): PassingMode {
    return access.read() ? readPassing : access.mutable() ? mutablePassing : ownedPassing;
}

// Read-only scalar loans can pass the value. Every mutable loan retains the place.
// The layout refines both rules for loans of slices and for callable values without an environment.
export function pointer(program: Program, type: TypeId, mode: PassingMode): boolean {
    if (program.types.kind(type).same(kindSlice)) {
        return true;
    }
    if (mode.owned()) {
        return false;
    }
    if (mode.mutable()) {
        return true;
    }
    const kind = program.types.storageKind(type);
    return (
        !kind.same(kindUnion) &&
        !kind.same(kindAbsence) &&
        !kind.numeric() &&
        !kind.same(kindChar) &&
        !kind.same(kindBoolean)
    );
}

export function viewAddress(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const part = program.types.member(type, i);
        if (absence(program, part)) {
            continue;
        }
        if (pointer(program, part, readPassing)) {
            return true;
        }
    }
    return false;
}
