/** [lld]
 * Own the published selection after demand and point coverage succeed.
 * Facts has no dependency on control. No partially built selection escapes.
 */
import { design } from "../../../design.js";
import type { borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Assembly } from "../../rows/program.js";
import type { Domain, SelectedBody } from "./bodies.js";
import type { Choice, Facts, SelectionIssue } from "../selection/facts.js";

/** [lld] The only public entry requests and failure type for select. */
export { ById, ByName, type Choice, SelectionIssue } from "../selection/facts.js";
/** [lld] Expose the entry identity used to start selection. */
export type { Entry } from "../../rows/boundary.js";
/** [lld] Expose demand origins for located selection diagnostics. */
export type { Demand, Subject, Source } from "../../rows/demand.js";
/** [lld] Expose the device entries selected in this run. */
export type { DeviceCapture, DeviceEnvironment, DeviceSupplier, SelectedKernels } from "../selection/demand.js";

/** [lld] One closed selection with a checked body index by number and domain. */
export class Selection {
    /** [lld] The exact facts borrowed during publication, now owned beside its sealed results. */
    readonly facts: Facts;

    /** [lld] Index each reached pair once. Reject unreached pairs and preserve identity on repeated reads. */
    constructor(facts: owned<Facts>, bodies: owned<List<SelectedBody>>) {
        design();
    }

    /** [lld]
     * Use the selected host number, including a Forward.number for a
     * specialized host helper, or the selected device position for Device.
     * Refuse an unreached pair. Never fold bindings by source identity.
     */
    body(number: uint32, domain: Domain): borrow<SelectedBody, this> {
        design();
    }
}

/** [lld]
 * Resolve entries against assembly.program and check publication before
 * returning success. Close Facts, then compute storage(program, facts) once.
 * Lend the index to publishBody for the duration of selection only. Publish
 * each reached host binding and each selected device instance once. Separate
 * instances sharing proof code preserve their own binding and supplier decisions. Allocate from assembly.stamps before
 * each build. A failure consumes its stamp, records the located issue and
 * withholds the entire selection. No loan of the assembly escapes.
 * Every later selection advances the same project counter.
 * Test builders pass their body counter into Assembly just as compile does.
 * Two selections must reject each other's references and produce identical
 * semantic output after removing private owner numbers.
 */
export function select(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    design();
}
