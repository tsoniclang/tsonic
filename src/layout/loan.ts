import type { Program } from "@program/rows/program";
import { kindBoolean, kindIndex, kindEntry, kindSlice } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

// Read-only scalar loans can pass the value. Every mutable loan retains the place.
export function pointer(program: Program, type: TypeId, mode: PassingMode): boolean {
    if (program.types.kind(type).same(kindSlice)) return true;
    if (mode.owned()) return false;
    if (mode.mutable()) return true;
    const kind = program.types.kind(type);
    return !kind.numeric() && !kind.same(kindBoolean) && !kind.same(kindIndex) && !kind.same(kindEntry);
}
