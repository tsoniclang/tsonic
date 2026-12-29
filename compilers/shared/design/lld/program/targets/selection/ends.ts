/** [lld]
 * Owns: Prove environment-free function types and settle their effect on release work in the selected output
 * A callable has no supplier, only internal entries with no environment,
 * an internal environment, or a possible outside supplier. Retain the
 * strongest requirement across suppliers.
 * Excludes: Erasing explicit native storage or changing the verified program
 */

import { design } from "../../../design.js";
import { type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Graph } from "../../../base/order/graph.js";
import { type borrow, type mut } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import type { TypeContents } from "../../types/type-contents.js";
import type { Dispatch } from "./dispatch.js";

export class SelectedEnds {
    constructor(program: Program, bodies: BodyList, contents: TypeContents, dispatch: Dispatch, outside: Outside) {
        design();
    }

    /** [lld] Propagate through owned parts, including exactly the selected closure captures. */
    owned(): borrow<Graph, this> {
        design();
    }

    /** [lld]
     * Suppress a callable's implicit external end only when every supplier
     * is internal and the type cannot enter from outside. Its selected owned
     * captures still contribute work and failure. Keep any explicit hook.
     */
    closed(type: TypeId): boolean {
        design();
    }

    /** [lld] A captured loan still needs an environment even when it owes no end. */
    environmentFree(type: TypeId): boolean {
        design();
    }
    visible(type: TypeId): boolean {
        design();
    }

    /** [lld] Spread physical retention through the same selected ownership edges. */
    spread(active: mut<Uint32Vector>): void {
        design();
    }
}
