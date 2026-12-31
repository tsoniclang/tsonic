/** [lld]
 * Owns: Propagate the directions in which callable values cross external and entry boundaries
 * Excludes: Native calls
 * Check supply separately from retention and escape. Follow incoming
 * results, writes, concrete fields and callback arguments, reversing
 * direction at calls. Reject every path where native code can supply a
 * refined scalar, including through a closed application.
 *
 * Keep the declared parameter along the path. A base bound permits
 * reading the underlying scalar. It gives no way to construct the
 * parameter from that scalar. Hidden storage of such a parameter can
 * retain and move existing typed values. Constructing or mutating its
 * container does not itself supply the element. Keep the storage edge
 * for retention and escape. Check actual deliveries independently.
 * A declared Month result, writable Month, concrete Month field or
 * Month supplied to a callback still needs a producer.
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

    /** [lld]
     * Whether outside code can supply a new value or replace one. Seed visible
     * formal positions of selected operations and all entry and driver positions.
     * Follow the same directions for mutable access, stored parts and calls.
     * Invocation exposes the signature and never the private environment.
     * Join all sources by closed type. Spread this fact before following private
     * captures for crossing and retention. Preserve gives and retained in full.
     */
    supplies(type: TypeId): boolean {
        design();
    }

    crosses(type: TypeId): boolean {
        design();
    }
}
