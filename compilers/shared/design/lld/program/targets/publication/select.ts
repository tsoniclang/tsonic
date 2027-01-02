/** [lld]
 * Own the published selection after demand and point coverage succeed.
 * Facts has no dependency on control. No partially built selection escapes.
 * Publish ordinary host instances once, callees before callers where possible.
 * After all transfer choices, record each read-only receiver and parameter by
 * its declared input row. Preserve body numbers, domains and public signatures.
 */
import type { IdList } from "../../../base/identity/list.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { Id } from "../../../base/identity/id.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import type { Field } from "../../../core/storage/layout.js";
import { design } from "../../../design.js";
import type { ClosureId, ModuleConstantId } from "../../../core/storage/key.js";
import type { Input } from "../../../core/storage/signature.js";
import type { borrow, ImplicitlyCopyable, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Assembly, Program } from "../../rows/program.js";
import type { Domain, SelectedBody } from "../control/bodies.js";
import type { Choice, Facts, SelectionIssue } from "../selection/facts.js";

/** [lld] The only public entry requests and failure type for select. */
export { ById, ByName, type Choice, SelectionIssue } from "../selection/facts.js";
/** [lld] Expose the entry identity used to start selection. */
export type { Entry } from "../../rows/boundary.js";
/** [lld] Expose demand origins for located selection diagnostics. */
export type { Demand, Subject, Source } from "../../rows/demand.js";
/** [lld] Expose the device entries selected in this run. */
export type { DeviceCapture, DeviceEnvironment, DeviceSupplier, SelectedKernels } from "../selection/demand.js";

/** [lld]
 * Owns the set of deliveries reaching every closed read union input, result,
 * binding, capture and field. Bind a named or synthetic binding to its slot
 * while publishing its body. Resolve the declared capture order to the same
 * nodes as the bindings. Resolve fields by their concrete layout identities.
 * Share one solved answer and lifetime per node across those interfaces.
 * The identities of whole storage owners supplying a field of any type are
 * a separate query. They do not classify union conversions.
 * Excludes target layout, address stability, copy cost and dispatch policy.
 *
 * Use the selected host bodies and the existing loan graph. Match a direct
 * call's receiver and arguments in formal order. Use the checked delivery at
 * the conversion, including a conversion inside a cast or a saved use. A
 * temporary lent to a reader preserves the operand's move, copy or loan.
 * Do not add a second delivery from the destination mode. A
 * smaller union stays distinct from a single alternative. An exact union
 * stored by value is a whole source. A forwarded read is not a new source.
 *
 * Follow same-type loans and exact reborrows through slots, results, fields,
 * implicit copies of forwarded reads and temporary storage used only to
 * satisfy a read mode. Stop at named owners and explicit copies.
 * Unknown origins include external entries, unresolved calls through
 * a function or interface, untracked projections and missing definitions.
 * Keep unknown alongside every known source. Propagate by set union until
 * stable. Mark a cycle without a source unknown, then propagate again.
 * Keep the existing lifetime answer independent of the delivery classes.
 *
 * The possible deliveries are independent. A plain copy is a checked copy of a payload, never an instruction to clone it. */
export class UnionSupply implements ImplicitlyCopyable {
    readonly whole: boolean;
    readonly moved: boolean;
    readonly copied: boolean;
    readonly lent: boolean;
    readonly narrower: boolean;
    readonly unknown: boolean;
    readonly escapes: boolean;

    constructor(classes: uint32, escapes: boolean) {
        design();
    }
    /** [lld] Union of source classes and escape obligations from two uses of the same place. */
    join(other: UnionSupply): UnionSupply {
        design();
    }
}

/** [lld] Index the same solved set by each public identity. Loan graph identities remain private. */
export class UnionSuppliers {
    constructor(program: Program, facts: Facts, bodies: List<SelectedBody>, bindings: owned<PairIndex>) {
        design();
    }

    /** [lld] The receiver, when present, occupies position zero. Null outside the selected read union inputs. */
    input(body: uint32, position: uint32): UnionSupply | null {
        design();
    }

    /** [lld]
     * At each delivery from a smaller union keep the actual source union
     * before conversion. Propagate distinct (supplier, source) pairs along
     * the same exact forwards as the narrower bit, including cycles. Return
     * those source types for a selected input in the same order of inputs
     * as input(). Return an empty list if none reach it. Never substitute
     * the destination or infer a source from its possible members. Other
     * supply classes, including unknown and escaping, remain independent.
     */
    narrowerSources(body: uint32, position: uint32): IdList<TypeRow> {
        design();
    }

    /** [lld] Host body and selected binding position, including a temporary used to hold a loan. */
    binding(body: uint32, position: uint32): UnionSupply | null {
        design();
    }

    /** [lld] Closure identity and declared position in its environment. */
    capture(closure: ClosureId, position: uint32): UnionSupply | null {
        design();
    }

    /** [lld] Concrete field identity. All three queries return null outside lent unions. */
    field(id: Id<Field>): UnionSupply | null {
        design();
    }

    /** [lld] Null if the selected body has no union result. */
    result(body: uint32): UnionSupply | null {
        design();
    }
}

/** [lld] Independent observations for one field of a closed type. Unknown can coexist with known uses. */
export class FieldExtraction implements ImplicitlyCopyable {
    readonly taken: boolean;
    readonly ended: boolean;
    readonly unknown: boolean;

    constructor(taken: boolean, ended: boolean, unknown: boolean) {
        design();
    }
}

/** [lld]
 * Index each selected host and device body at publication, after transfer selection.
 * Keep every enclosing field of a destructive path, indexed by the concrete type
 * immediately before that step and its layout position. Expand a shared field
 * through its member positions. A dereference or indexed access starts a new
 * ownership path. A union arm preserves its enclosing storage.
 * Include takes, selected transfers, unpacking and the end of an installed field
 * even if the field is later refilled. Exclude initial installation, cleanup of
 * incomplete construction and whole owner destruction. Under a constructor
 * receiver, a nested assembled owner still has its own fields.
 * During this same walk, record location-sensitive uses on every enclosing
 * concrete field and union arm. Expand a shared projection to its possible
 * arms and member fields. A change or mutable loan, identity comparison,
 * or loan required beyond a confined read needs the place. Use the selected
 * loan's lifetime and storage marks, including unknown and foreign uses.
 * A direct constructor installation and a value read alone add no demand.
 * Preserve the union type and active member type at each arm step.
 */
export class StorageObservations {
    /** [lld] Retain the proven independent callable positions alongside the two field indexes. */
    readonly independent: PairIndex;
    readonly taken: PairIndex;
    readonly ended: PairIndex;

    readonly placeFields: PairIndex;
    readonly placeArms: PairIndex;

    constructor(
        independent: owned<PairIndex>,
        taken: owned<PairIndex>,
        ended: owned<PairIndex>,
        placeFields: owned<PairIndex>,
        placeArms: owned<PairIndex>,
    ) {
        design();
    }
}

/** [lld] One closed selection with a checked body index by number and domain. */
export class Selection {
    /** [lld] The exact facts borrowed during publication, now owned beside its sealed results. */
    readonly facts: Facts;

    /** [lld] Classify union deliveries once across the selected bodies before publishing the selection. */
    readonly unions: UnionSuppliers;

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
        storage: owned<StorageObservations>,
        unions: owned<UnionSuppliers>,
    ) {
        design();
    }

    /** [lld] Add unknown independently if this type crosses the selected program boundary. */
    fieldExtraction(type: TypeId, position: uint32): FieldExtraction {
        design();
    }

    /** [lld] Preserve an observed field place or an owner that crosses the boundary. */
    fieldNeedsPlace(owner: TypeId, position: uint32): boolean {
        design();
    }

    /** [lld] Preserve an observed alternative place or a union that crosses the boundary. */
    armNeedsPlace(union: TypeId, member: TypeId): boolean {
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
