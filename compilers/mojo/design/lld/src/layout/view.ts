/** [lld]
 * Owns: Retain native backing for demanded external views.
 * Excludes: Recomputing the selected set or traversing a proof body.
 */

import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export const releaseName = "release";

export class Views {
    /** [lld] Carry a count in every receiving interface with a selected slice delivery, including indirect deliveries from widening. */
    constructor(program: Program, selection: Selection) {
        design();
    }

    /** [lld] The closed set of read subjects in shared dispatch order. Any owned, exported or mutating delivery requires an opaque word for the whole interface. */
    receivers(type: TypeId): uint32 {
        design();
    }

    /** [lld] Concrete type of the selected subject at this position. */
    subject(type: TypeId, position: uint32): TypeId {
        design();
    }

    counts(type: TypeId): boolean {
        design();
    }
}
