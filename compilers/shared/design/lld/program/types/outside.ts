/** [lld]
 * Owns: Propagate the directions in which callable values cross external and entry boundaries
 * Excludes: Native calls
 * An incoming value must have an authorized producer. Reject incoming
 * refined scalars at external results, writable inputs and callback
 * arguments. Follow the existing direction and stored parts of the
 * closed type, reversing direction at calls. Type exposure alone does
 * not supply a value. Typed moves of existing elements preserve identity.
 */

import { design } from "../../design.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { DemandIndex } from "../rows/demand.js";
import type { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "./type-contents.js";

export class Outside {
    constructor(program: Program, bodies: BodyList, contents: TypeContents, selected: DemandIndex | null) {
        design();
    }

    taskRoot(): boolean {
        design();
    }

    /** [lld]
     * A mutable entry input crosses in both directions. Its loan ends at
     * the call. Only the result seeds retention at an entry. Follow the
     * contents available to the outside and inputs kept by externals.
     */
    retained(type: TypeId): boolean {
        design();
    }

    gives(type: TypeId): boolean {
        design();
    }

    crosses(type: TypeId): boolean {
        design();
    }
}
