/** [lld] Read a selected application through the path and occurrence of the written proof.
 * Keep the answers of type tests independent of whether the test still has an expression.
 * Only a checked removal in the original extent can make a use unreachable. A missing
 * correspondence, a generated tail or the wrong path is an internal error.
 * A selected call gives its executable target. Use the caller's open key for substitution.
 * Read checks at the matched phase, excluding phases added by conversion. */
import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import type { BodyId, ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { TypeRow } from "../../../types/rows/type-rows.js";
import type { uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import type { Site } from "./need.js";
import type { Needs } from "./sites.js";

export class Uses {
    constructor(program: Program, selected: Selection, needs: Needs) {
        design();
    }
    path(application: InstanceId, path: uint32): BodyId | null {
        design();
    }
    test(application: BodyId, site: Site): boolean | IdList<TypeRow> | null {
        design();
    }
    /** [lld] A removed point has evidence in the checked projection of this path. */
    excluded(application: BodyId, site: Site): boolean {
        design();
    }
    target(application: BodyId, site: Site): InstanceId | ExternalId | null {
        design();
    }
    check(application: BodyId, site: Site): SiteCheck | null {
        design();
    }
}
