import type { ResultBinding } from "@types/rows/origins";
import type { CallSignature } from "@core/storage/signature";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";

export function originIndex(parameter: uint32 | null, receiver: boolean): uint32 {
    if (parameter === null) {
        return 0;
    }
    return receiver ? parameter + 1 : parameter;
}

export class InputLoan implements ImplicitlyCopyable {
    readonly bound: boolean;
    readonly carriedOnly: boolean;

    constructor(bound: boolean, carriedOnly: boolean) {
        this.bound = bound;
        this.carriedOnly = carriedOnly;
    }
}

// A result borrowed through a field can outlive the address used
// to access the containing value. A direct loan also needs that address.
export function inputLoan(binding: ResultBinding, receiver: boolean, index: uint32): InputLoan {
    let carried = false;
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const origin = binding.at(i);
        if (originIndex(origin.parameter, receiver) === index) {
            if (!origin.carried) {
                return new InputLoan(true, false);
            }
            carried = true;
        }
    }
    return new InputLoan(carried, carried);
}

export function signatureLoan(program: Program, signature: CallSignature, index: uint32): InputLoan {
    return inputLoan(program.types.binding(signature.origins), signature.receiver, index);
}
