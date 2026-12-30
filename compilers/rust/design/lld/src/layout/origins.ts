/** [lld]
 * Owns: Input indices and result loan origins shared by layout and emit.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Layout } from "./layout.js";
import type { TypeId } from "@types/rows/type-rows";
import type { ResultBinding } from "@types/rows/origins";
import type { CallSignature } from "@core/storage/signature";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";

export function originIndex(parameter: uint32 | null, receiver: boolean): uint32 {
    design();
}

/** [lld] Result lifetime participation of one native parameter. */
export class InputLoan implements ImplicitlyCopyable {
    readonly bound: boolean;
    /** [lld] The result borrows the address used to access the input. */
    readonly address: boolean;
    /** [lld] The result borrows what the input refers to. It can outlive the address. */
    readonly content: boolean;
    /** [lld] The content is named apart from the address, see separateContent. */
    readonly separate: boolean;

    constructor(address: boolean, content: boolean, separate: boolean) {
        design();
    }
}

/** [lld] Use origin.parameter and origin.carried. A direct origin binds the outer reference even when there are also carried origins. */
export function inputLoan(
    layout: Layout,
    result: TypeId,
    binding: ResultBinding,
    receiver: boolean,
    index: uint32,
): InputLoan {
    design();
}

/** [lld] The content of this result has a lifetime apart from its loan: an exclusive result with loans inside, whose origins all
 * lend their own address. Called for the result by routine, types/arrow and types/interface, and by inputLoan for each input. */
export function separateContent(layout: Layout, result: TypeId, binding: ResultBinding): boolean {
    design();
}

export function signatureLoan(program: Program, layout: Layout, signature: CallSignature, index: uint32): InputLoan {
    design();
}
