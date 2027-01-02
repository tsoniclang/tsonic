/** [lld]
 * The signature of one member, from the need and not from a caller: its inputs and its result with the terms
 * of the interface, `[UnscopedRef]` or `Loan<TSelf>` as the contract asks, and the executor if an answer in
 * the range needs it. The interface, the native bound, the policies and the calls use this one signature.
 */
import { design } from "../../design.js";
import type { Layout } from "../../layout/layout.js";
import type { MemberSignature } from "../../tree/choice.js";
import type { Need } from "@program/targets/needs/need";
import type { Type } from "../../tree/type.js";

export function memberSignature(layout: Layout, need: Need): MemberSignature {
    design();
}

/** [lld] The same signature in a struct that answers, with its type for `TSelf` and the arguments of the bound for the parameters of the interface. */
export function answeringSignature(layout: Layout, need: Need, own: Type, given: Type[]): MemberSignature {
    design();
}
