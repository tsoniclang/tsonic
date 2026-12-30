import type { uint32 } from "@platform/core";
import { mutablePassing, ownedPassing, readPassing } from "@types/rows/type-rows";
import type { ResultMode } from "@types/rows/origins";
import { absence } from "./union.js";
import { kindCallable } from "@types/domains/domains";
import type { Layout } from "./layout.js";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion, kindChar, kindBoolean, kindSlice } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

// The way a callable value hands over its result.
export function resultPassing(access: ResultMode): PassingMode {
    return access.read() ? readPassing : access.mutable() ? mutablePassing : ownedPassing;
}

// Read-only scalar loans can pass the value. Every mutable loan retains the place.
export function pointer(program: Program, type: TypeId, mode: PassingMode, layout: Layout | null): boolean {
    if (layout !== null && mode.read() && layout.sliced(type)) {
        return false;
    }
    if (program.types.kind(type).same(kindSlice)) {
        return true;
    }
    if (mode.owned()) {
        return false;
    }
    if (mode.mutable()) {
        return true;
    }
    if (program.types.kind(type).same(kindUnion)) {
        return false;
    }
    const kind = program.types.kind(type);
    if (kind.same(kindCallable) && layout !== null && layout.arrow(program, type).pointer) {
        return false;
    }
    return !kind.same(kindAbsence) && !kind.numeric() && !kind.same(kindChar) && !kind.same(kindBoolean);
}

export function viewAddress(program: Program, layout: Layout | null, type: TypeId): boolean {
    if (layout !== null && layout.sliced(type)) {
        return true;
    }
    if (!program.types.kind(type).same(kindUnion)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const part = program.types.member(type, i);
        if (absence(program, part)) {
            continue;
        }
        if ((layout !== null && layout.sliced(part)) || pointer(program, part, readPassing, layout)) {
            return true;
        }
    }
    return false;
}
