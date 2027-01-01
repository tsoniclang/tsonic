/** [lld]
 * Owns: Retain native backing for demanded external views.
 * Excludes: Recomputing the selected set or traversing a proof body.
 */

import { design } from "../../design.js";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export const releaseName = "release";

export class Views {
    /** [lld] Carry a count in every receiving interface with a selected slice delivery, including indirect deliveries from widening. */
    constructor(program: Program, selection: Selection) {
        design();
    }

    counts(type: TypeId): boolean {
        design();
    }
}
