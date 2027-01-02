import { design } from "../../design.js";
import type { AppliedAnswer } from "../../layout/generic/applied.js";
import type { GenericForm } from "../../layout/generic/classes.js";
import type { Layout } from "../../layout/layout.js";
import { MemberSignature } from "../../tree/choice.js";

/** [lld] The signature for the interface, with the names of the first caller. */
export function openMember(layout: Layout, member: uint32): MemberSignature | null {
    design();
}

/** [lld] The same signature in the policy of a closed type, with the types of Policies.supplies for the parameters. */
export function closedMember(
    layout: Layout,
    member: uint32,
    type: uint32,
    own: string,
    method: uint32 | null,
): MemberSignature | null {
    design();
}

export function appliedMember(
    layout: Layout,
    member: uint32,
    form: GenericForm,
    own: string,
    answer: AppliedAnswer,
): MemberSignature | null {
    design();
}
