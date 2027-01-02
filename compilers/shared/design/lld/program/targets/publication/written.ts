/** [lld]
 * Publish the joined body of each definition for the function and for each of its arrows: declared types,
 * original sites and the proof that program/templates/forms.ts obtained. Keep each verified alternative
 * available for coverage, also for a single application. Several proofs can serve one output group.
 * Reuse the ordinary body of a routine without formals
 * and of an application that has every site and mark. Preserve every closed selection.
 * Each application maps its expressions and bindings to those of the form by source place and step.
 * Validate even an empty answer against the stamp and range of the form.
 * One membership chain per written proof also supplies needs/groups.ts.
 */
import { design } from "../../../design.js";
import type { borrow, uint32 } from "../../../platform/core.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { BindingRef, Occurrence } from "../../../core/bodies/structure.js";
import type { Program } from "../../rows/program.js";
import type { SelectedBody } from "../control/bodies.js";
import type { Selection } from "./select.js";

export class Written {
    /** [lld] Index the selected members of each verified form by the identity of the checked
     * proof. A projection for publication has a stamp distinct from the application.
     * Use the enclosing proof and the original path even for a renumbered arrow. */
    constructor(program: Program, selected: Selection) {
        design();
    }

    /** [lld] The number of the form that holds this application. Equal for all with the same declaration and choices. */
    /** [lld] Next selected application plus one, or zero at the end of this form. */
    after(number: uint32): uint32 {
        design();
    }

    form(id: BodyId): uint32 {
        design();
    }

    body(selection: Selection, form: uint32): borrow<SelectedBody, this | selection> {
        design();
    }

    /** [lld] Validate the form stamp, path and binding extent even for an absent result.
     * Resolve declared bindings by original declaration. For an added home, follow
     * the original source slot across both proofs. Match verifier-created error
     * storage by role and offered constants by the source yield and phase.
     * Never infer correspondence from two suffixes having the same length.
     * Null means the member has no corresponding place. */
    binding(id: BodyId, at: BindingRef): BindingRef | null {
        design();
    }

    /** [lld] The place of this application that stands at a place of the form. Null if it does not reach it. */
    here(id: BodyId, at: Occurrence): Occurrence | null {
        design();
    }
}
