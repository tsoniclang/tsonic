import type { ResultBinding } from "@types/rows/origins";
import type { CallSignature } from "@core/storage/signature";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";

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
