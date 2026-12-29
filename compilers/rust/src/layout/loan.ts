import { lendsInput } from "./origins.js";
import type { CallSignature } from "@core/storage/signature";
import type { uint32 } from "@platform/core";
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
    return !kind.same(kindAbsence) && !kind.numeric() && !kind.same(kindChar) && !kind.same(kindBoolean);
}

// A non-retained synchronous loan already crosses the boundary as a
// reference. A suspended or result-bearing address needs its caller.
export function callerLoan(program: Program, layout: Layout, signature: CallSignature, suspended: boolean): boolean {
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (!pointer(program, input.type, input.content, layout)) {
            continue;
        }
        if (suspended || lendsInput(program, signature, i)) {
            return true;
        }
    }
    return false;
}
