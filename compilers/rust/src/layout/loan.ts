import { kindCallable } from "@types/domains/domains";
import type { Layout } from "./layout.js";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion, kindChar, kindBoolean, kindSlice } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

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
