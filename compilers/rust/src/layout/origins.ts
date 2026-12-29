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

// An origin identifies which input loans participate in the result.
// Independent inputs retain their own, possibly shorter, lifetimes.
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
