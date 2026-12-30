import type { Layout } from "./layout.js";
import type { TypeId } from "@types/rows/type-rows";
import type { ResultBinding } from "@types/rows/origins";
import type { CallSignature } from "@core/storage/signature";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { resultPassing } from "./loan.js";

export function originIndex(parameter: uint32 | null, receiver: boolean): uint32 {
    if (parameter === null) {
        return 0;
    }
    return receiver ? parameter + 1 : parameter;
}

export class InputLoan implements ImplicitlyCopyable {
    readonly bound: boolean;
    readonly address: boolean;
    readonly content: boolean;
    readonly separate: boolean;

    constructor(address: boolean, content: boolean, separate: boolean) {
        this.separate = separate;
        this.bound = address || content;
        this.address = address;
        this.content = content;
    }
}

// A direct origin lends the address used to access the input. A carried
// origin lends what the input refers to, and can outlive that address. An
// exclusive reference to a value with a lifetime needs both to agree.
export function inputLoan(
    layout: Layout,
    result: TypeId,
    binding: ResultBinding,
    receiver: boolean,
    index: uint32,
): InputLoan {
    let direct = false;
    let carried = false;
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const origin = binding.at(i);
        if (originIndex(origin.parameter, receiver) === index) {
            if (origin.carried) {
                carried = true;
            } else {
                direct = true;
            }
        }
    }
    const content = carried || (direct && !binding.access.read() && layout.lifetime(result));
    return new InputLoan(direct, content, separateContent(layout, result, binding));
}

// An exclusive reference fixes the lifetimes inside of what it refers to. Where every origin lends its own address, those
// lifetimes stay apart from the loan, so the owner is free again when the loan ends.
export function separateContent(layout: Layout, result: TypeId, binding: ResultBinding): boolean {
    if (
        !binding.access.mutable() ||
        !layout.lifetime(result) ||
        !layout.pointer(result, resultPassing(binding.access))
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        if (binding.at(i).carried) {
            return false;
        }
    }
    return binding.count() !== 0;
}

export function signatureLoan(program: Program, layout: Layout, signature: CallSignature, index: uint32): InputLoan {
    const binding = program.types.binding(signature.origins);
    return inputLoan(layout, signature.result, binding, signature.receiver, index);
}
