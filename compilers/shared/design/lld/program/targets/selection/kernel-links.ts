/** [lld]
 * Owns: Selected host forwarding, submission positions and fixed device suppliers
 * Excludes: Device discovery, the public expression form and target adapters
 */
import { design } from "../../../design.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { DeviceSupplier } from "./demand.js";
import type { Facts, SelectionIssue } from "./facts.js";

/** [lld] The exact edges, fixed suppliers and construction layouts of this selection. */
export class KernelLinks {
    /** [lld] A conflicting or unresolved required link withholds the selection. */
    readonly issue: SelectionIssue | null;

    /** [lld]
     * Index exact selected host edges and launches by the expression owning
     * their linked operation. A forwarding edge must lead to a selected host.
     * A submission must use the recorded call input, never its receiver.
     * Reject conflicting destinations and duplicate launch positions.
     *
     * Each fixed slot needs a selected layout. Check callable captures against
     * the binding environment. For each reached closure build match its fixed
     * result to the function at that operation and its owning FunctionValue
     * completion point. Reject missing or conflicting layouts. Calls that
     * use the same operation key space are not builds. Match an invocation by
     * body, exact environment and method site only if one was selected.
     * A capture passed on without a call keeps its layout without demanding
     * executable code. Missing or conflicting required calls are located
     * errors. Validate every direct use against the matching destination.
     */
    constructor(program: Program, facts: Facts) {
        design();
    }

    /** [lld] Answer for this host expression alone, including a bound helper value. */
    forward(host: uint32, expression: uint32): uint32 | null {
        design();
    }

    /** [lld] Whether this expression submits at least one kernel. */
    submits(host: uint32, expression: uint32): boolean {
        design();
    }

    /** [lld] Translate an original argument position to its selected launch index. */
    launch(host: uint32, expression: uint32, input: uint32): uint32 | null {
        design();
    }

    /** [lld] The layout at a reached closure construction of this selected device only. */
    layout(device: uint32, expression: uint32): uint32 | null {
        design();
    }

    /** [lld] Supply each fixed device slot even if no call needs it. */
    supplier(device: uint32, slot: SlotId): DeviceSupplier | null {
        design();
    }
}
