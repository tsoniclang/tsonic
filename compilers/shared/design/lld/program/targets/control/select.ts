/** [lld]
 * Own the published selection after demand and point coverage succeed.
 * Facts has no dependency on control. No partially built selection escapes.
 * Publish ordinary host instances once, callees before callers where possible.
 * After all transfer choices, record each read-only receiver and parameter by
 * its declared input row. Preserve body numbers, domains and public signatures.
 */
import type { Id } from "../../../base/identity/id.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import type { Field } from "../../../core/storage/layout.js";
import { design } from "../../../design.js";
import type { ClosureId, ModuleConstantId } from "../../../core/storage/key.js";
import type { Input } from "../../../core/storage/signature.js";
import type { borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Assembly, Program } from "../../rows/program.js";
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

    /** [lld]
     * Index each reached body and domain once. Reject unreached pairs.
     * Index the logical environment once per reached ClosureId, including
     * closures constructed as function values and fixed nested suppliers
     * without an invocation. Use the closed capture slots in their declared
     * order. Each Input copies the slot type and content. Keep no loan of
     * program. A layout requires neither a host body nor a device call.
     */
    constructor(
        program: Program,
        facts: owned<Facts>,
        bodies: owned<List<SelectedBody>>,
        independent: owned<PairIndex>,
    ) {
        design();
    }

    /** [lld] Read the storage proof for one incoming host formal including the receiver. Missing means false. */
    independentInput(body: uint32, position: uint32): boolean {
        design();
    }

    /** [lld] Read the proof shared by all installations of this closed field. Missing means false. */
    independentField(field: Id<Field>): boolean {
        design();
    }

    /** [lld]
     * Compute Frames once for the selection. Read the component of a host
     * body by its BodyList number. Return null outside a cycle, including
     * a one-way caller of a recursive body. A self edge counts as a cycle.
     */
    frameCircle(body: uint32): uint32 | null {
        design();
    }

    /** [lld]
     * The one capture signature for construction and declaration of this
     * closure in every domain. Return the same fields on repeated reads,
     * an empty list for a reached closure without captures, and reject an
     * unselected id. Never choose an arbitrary launch or invocation.
     * Binding identities and storage belong to each selected body. Nested
     * fixed layouts belong to DeviceSupplier and can differ between
     * instances of this same closure.
     */
    environment(id: ClosureId): borrow<List<Input>, this> {
        design();
    }

    /** [lld]
     * Query LoanLifetimes on this declaration's own node. A result,
     * field, task or generator frame or outside code may keep a loan
     * beyond the originating step. A call that only reads the constant
     * locally does not require that lifetime. Unused constants return
     * false. Writers choose storage from this answer without tracing loans.
     */
    constantLoanEscapes(id: ModuleConstantId): boolean {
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
 * returning success. Close Facts, including the storage index, once.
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

/** [lld]
 * Select the same entries and storage with explicit prior occupancy
 * at frame writes. Ordinary select omits these observations.
 */
export function selectWithFrameStorage(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    design();
}
