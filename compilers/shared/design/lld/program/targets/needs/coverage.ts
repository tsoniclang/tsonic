/** [lld]
 * The table that lets an application use the joined body. For each site of the joined body, by its
 * place in the source and the step there, and for each property record what the application does.
 * Properties: target and suppliers, modes, loans and origins, failure and its continuation, waiting,
 * executor, domain, run-time check, work and order of ends.
 * An equal property needs nothing. For an unequal one find the need of this site that carries exactly this
 * property, and then its answer: Native or Parameter with the supplier that the callers pass for this
 * application, or Separate, and then the property has to be equal. A need without a supplier covers nothing.
 * An end without work is supplied by an operation that does nothing.
 * `not reached` is allowed only if the closed body of the application has no such site. The reason is the
 * number or the choice that dropped it. Everywhere else a missing entry is a gap.
 * Compare in the order of the source, and give the first uncovered property with its site.
 */
import { design } from "../../../design.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { SelectedBody } from "../control/bodies.js";
import type { Selection } from "../publication/select.js";
import type { Requirements } from "./carry.js";
import type { Site } from "./need.js";
import type { Needs } from "./sites.js";

export class Gap implements ImplicitlyCopyable {
    readonly application: BodyId;
    readonly site: Site;
    readonly property: uint32;
    constructor(application: BodyId, site: Site, property: uint32) {
        design();
    }
}

/** [lld] Null if the joined body covers the application. */
export function uncovered(
    program: Program,
    selected: Selection,
    needs: Needs,
    requirements: Requirements,
    joined: SelectedBody,
    application: BodyId,
): Gap | null {
    design();
}
