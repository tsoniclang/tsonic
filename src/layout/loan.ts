import type { Program } from "@program/rows/program";
import { kindBoolean, kindIndex } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

// Read-only scalar loans can pass the value. Every mutable loan retains the place.
export function pointer(program: Program, type: TypeId, mode: PassingMode): boolean {
    if (mode.owned()) return false;
    if (mode.mutable()) return true;
    const kind = program.types.kind(type);
    return !kind.numeric() && !kind.same(kindBoolean) && !kind.same(kindIndex);
}
