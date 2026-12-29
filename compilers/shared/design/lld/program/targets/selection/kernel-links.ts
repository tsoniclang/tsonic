/** [lld]
 * Owns: Selected host forwarding, submission positions and fixed device suppliers
 * Excludes: Device discovery, the public expression form and target adapters
 */
import { design } from "../../../design.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Facts, SelectionIssue } from "./facts.js";

export class KernelLinks {
    /** [lld] A conflicting or unresolved required link withholds the selection. */
    readonly issue: SelectionIssue | null;

    /** [lld]
     * Index exact selected host edges and launches by the expression owning
     * their linked operation. A forwarding edge must lead to a selected host.
     * A submission must use the recorded call input, never its receiver.
     * Reject conflicting destinations and duplicate launch positions.
     *
     * Resolve each fixed capture against the selected device instance with
     * that body, exact environment and method site. Validate any direct use
     * against that resolution. Keep lookup local to this selection.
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

    /** [lld] Exact device number for a fixed capture. Null for other bindings. */
    capture(device: uint32, slot: SlotId): uint32 | null {
        design();
    }
}
