/** [lld] Read a selected application through the path and occurrence of the written proof.
 * A surviving coalescence tests the absence arm of the checked left operand.
 * Its test has no separate selected expression. A folded answer still takes precedence.
 * A nonunion match gives the single matched type, including absence.
 * A union match gives its members. A known false result needs no member.
 * Keep the answers of type tests independent of whether the test still has an expression.
 * Only a checked removal in the original extent can make a use unreachable. A missing
 * correspondence, a generated tail or the wrong path is an internal error.
 * A selected call gives its executable target. Use the caller's open key for substitution.
 * Read checks at the matched phase, excluding phases added by conversion. A phase
 * removed from a retained occurrence needs its own exact removal evidence. */
import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import type { BodyId, ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { TypeRow } from "../../../types/rows/type-rows.js";
import type { uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Point, Occurrence } from "../../../core/bodies/structure.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import { type PrimitiveWitness } from "../../../types/domains/operators.js";
import type { Site } from "./need.js";
import type { TestAnswer } from "./answers.js";
import type { Needs } from "./sites.js";

export class Uses {
    /** [lld] The selected occurrence or its checked forwarding. Only an excluded site returns null. */
    local(application: BodyId, site: Site): Occurrence | null {
        design();
    }

    constructor(program: Program, selected: Selection, needs: Needs) {
        design();
    }
    path(application: InstanceId, path: uint32): BodyId | null {
        design();
    }
    /** [lld] A reached site's unrestricted closed partition. A dropped occurrence has no answer. */
    whole(application: BodyId, site: Site): TestAnswer | null {
        design();
    }

    /** [lld] For disposal, the surviving call result identifies a reached site.
     * A retained background handoff means detach, an erased handoff with an
     * ordinary operand means end. Check this against the actual result type. */
    test(application: BodyId, site: Site): boolean | IdList<TypeRow> | null {
        design();
    }
    /** [lld] A removed point has evidence in the checked projection of this path. */
    excluded(application: BodyId, site: Site): boolean {
        design();
    }
    target(application: BodyId, site: Site): InstanceId | ExternalId | PrimitiveWitness | null {
        design();
    }
    /** [lld] Return the point in the published application corresponding to this written event.
     * Validate both owners and translate the publication stamp before consulting the proof.
     * Compare source positions within the same path, including when a template was rebuilt. */
    event(application: BodyId, site: Site): Point | null {
        design();
    }
    check(application: BodyId, site: Site): SiteCheck | null {
        design();
    }
}
