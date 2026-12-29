import type { ResultBinding } from "@types/rows/origins";
import type { CallSignature } from "@core/storage/signature";
import type { uint32 } from "@platform/core";
import type { Layout } from "./layout.js";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion, kindChar, kindBoolean, kindIndex, kindEntry, kindSlice } from "@types/domains/domains";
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
    return (
        !kind.same(kindAbsence) &&
        !kind.numeric() &&
        !kind.same(kindChar) &&
        !kind.same(kindBoolean) &&
        !kind.same(kindIndex) &&
        !kind.same(kindEntry)
    );
}

export function originIndex(parameter: uint32 | null, receiver: boolean): uint32 {
    if (parameter === null) {
        return 0;
    }
    return receiver ? parameter + 1 : parameter;
}

// A reference gives the callee a fresh tag. A returned or retained loan
// must instead preserve the caller's pointer through the entire call.
export function lends(binding: ResultBinding, receiver: boolean, index: uint32): boolean {
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        if (originIndex(binding.at(i).parameter, receiver) === index) {
            return true;
        }
    }
    return false;
}

export function lendsInput(program: Program, signature: CallSignature, index: uint32): boolean {
    return lends(program.types.binding(signature.origins), signature.receiver, index);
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
