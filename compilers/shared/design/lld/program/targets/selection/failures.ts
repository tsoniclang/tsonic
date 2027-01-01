/** [lld]
 * Owns: Settle invocation and release failure together for one selection from checked paths, hooks and owned parts
 * Excludes: Checking source or planning cleanup
 */

import { design } from "../../../design.js";
import { Id } from "../../../base/identity/id.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { Requirement } from "../../../core/storage/layout.js";
import { type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import type { Context } from "./cycles.js";
import { type Dispatch } from "./dispatch.js";
import type { SelectedEnds } from "./ends.js";

export class Failures {
    /** [lld]
     * Use the same program, body numbering and contents as discovery.
     * Combine the final demand, dispatch, outside calls and selected ends
     * in one implication graph for calls and releases. Discharge an empty
     * local end here. Every other slot premise follows its release type.
     * For a machine operation, use the verified failure paths separately.
     * An end of removed elements depends on release of the element type.
     * A resize that calls a known clone can also fail through that call.
     * Either path can establish failure. An independent native failure
     * remains possible regardless of the selected element release.
     */
    constructor(context: Context, index: DemandIndex, dispatch: Dispatch, outside: Outside, ends: SelectedEnds) {
        design();
    }

    body(number: uint32): boolean {
        design();
    }
    /** [lld]
     * For a closed callable or interface propagate failure from its
     * selected owned captures or implementations. Keep explicit hooks
     * and unknown external release failures.
     */
    release(type: TypeId): boolean {
        design();
    }
    value(type: TypeId): boolean {
        design();
    }
    requirement(id: Id<Requirement>): boolean {
        design();
    }

    /** [lld]
     * Report the invocation only. The separate shortening action carries
     * the end of removed elements, even at the same operation number.
     */
    operation(program: Program, number: uint32, id: OperationId): boolean {
        design();
    }
}
