/** [lld]
 * The Type row is the single demand for a representation. A test of a
 * narrowed place reads its carrier. The flow subset in the proof is not
 * a value, place or expression of its own. Its presence in a signature,
 * field, delivery or actual expression demands the ordinary Type row even
 * when the same subset was tested elsewhere. End still requests Type.
 * Defer receiver-bound job entry until supplier demand is known. Always demand the submission itself.
 * Owns: Close selected uses and keep their reasons, homes and first sites
 *   and select the frame for retained starts and either form of background handoff
 *   and request report only for a reached core Background statement
 * Excludes: Loading native providers
 */

import { design } from "../../../design.js";
import { Jobs } from "./jobs.js";
import { IdList } from "../../../base/identity/list.js";
import type { PassingMode, TypeId } from "../../../types/rows/type-rows.js";
import type { ClosureId } from "../../../core/storage/key.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import type { Entry } from "../../rows/boundary.js";
import { Demand, DemandIndex } from "../../rows/demand.js";
import type { KernelInstance, KernelLaunch } from "../../rows/kernels.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import type { Reached } from "./invocations.js";
import { type Context, Requests } from "./cycles.js";

/** [lld]
 * A field of a fixed device environment in the original capture order.
 * Its type and mode are the same closed slot facts as the corresponding
 * Selection.environment input. Only the nested layout depends on the
 * binding of this fixed instance.
 */
export class DeviceCapture implements ImplicitlyCopyable {
    /** [lld] Closed type of the field, including for an uncalled function. */
    readonly type: TypeId;
    /** [lld] Preserve the field's verified ownership or access mode. */
    readonly mode: PassingMode;
    /** [lld] Index the nested environment for a fixed function. Null for an ordinary field. */
    readonly layout: uint32 | null;

    constructor(type: TypeId, mode: PassingMode, layout: uint32 | null) {
        design();
    }
}

/** [lld] A function held in an environment need not have a selected invocation. */
export class DeviceSupplier implements ImplicitlyCopyable {
    /** [lld] Index in SelectedKernels.environments, including an empty environment. */
    readonly layout: uint32;
    /** [lld] Number in the device domain, null when this supplier has no selected call. */
    readonly invocation: uint32 | null;

    constructor(layout: uint32, invocation: uint32 | null) {
        design();
    }
}

/** [lld] One retained environment for a fixed body and its bindings, even without a call. */
export class DeviceEnvironment {
    /** [lld] Original closure for host packaging. A named function has no closure. */
    readonly closure: ClosureId | null;
    /** [lld] All fields of this environment in capture order, including data and nested functions. */
    readonly fields: List<DeviceCapture>;

    constructor(closure: ClosureId | null, fields: owned<List<DeviceCapture>>) {
        design();
    }
}

export class SelectedKernels {
    /** [lld] Index by layout. Neither a call nor a signature match is needed to identify the original closure. */
    environments: List<DeviceEnvironment>;
    launches: IdList<KernelLaunch>;
    hosts: IdList<KernelInstance>;
    /** [lld] Selected device number to the exact instance with its bindings and method site. */
    devices: IdList<KernelInstance>;

    constructor() {
        design();
    }

    /** [lld]
     * Register each selected host instance once before following its outgoing
     * edges. Register unbound roots first. The first binding of each proof
     * body keeps its BodyList number. Further distinct bindings get fresh
     * numbers starting at bodyCount. Recursion reuses the reservation.
     */
    includeHost(this: mut<SelectedKernels>, index: uint32, body: uint32, bodyCount: uint32): void {
        design();
    }

    /** [lld] Test selection without inserting a second reservation for this instance. */
    includesHost(index: uint32): boolean {
        design();
    }

    /** [lld] Number of extra host numbers reserved beyond the original body list. */
    additionalHosts(): uint32 {
        design();
    }

    /** [lld] Return the selected host number for this exact kernel host instance. */
    hostNumber(index: uint32): uint32 {
        design();
    }

    /** [lld] Reverse hostNumber for publication. Null for an ordinary host with no kernel environment. */
    hostInstance(number: uint32): uint32 | null {
        design();
    }

    /** [lld] Reserve one dense number per distinct selected kernel instance, even for a shared proof body. */
    includeDevice(this: mut<SelectedKernels>, index: uint32): void {
        design();
    }

    /** [lld]
     * Reserve layouts in the order of fixed values in the selected device.
     * Include formal inputs, locals, captures and the result of each reached
     * closure build. Intern by fixed function, including its exact bindings.
     * Expand their nested fields in capture order without adding executable demand.
     * The caller asks for the layout of every newly included field type.
     */
    includeEnvironments(this: mut<SelectedKernels>, context: Context, index: uint32): void {
        design();
    }

    /** [lld] Internal lookup by fixed function, independent of device number. Null for an absent layout. */
    layoutNumber(fixed: uint32): uint32 | null {
        design();
    }

    /** [lld] Translate a launch entry or a nested call's kernel instance to the selected device number. */
    deviceNumber(index: uint32): uint32 {
        design();
    }
}

/** [lld]
 * For each selected host and device body, request layout for the types of
 * its slots, places and typed expression results. Include operands without a
 * distinct storage or operation, such as a cast that changes only the view.
 * Use the same first-demand index. Layout alone never selects executable work.
 */
export class Discovery {
    jobs: Jobs;
    requests: Requests;

    constructor(rows: mut<List<Demand>>, context: Context) {
        design();
    }

    attributes(this: mut<Discovery>, program: Program, result: mut<List<uint32>>): void {
        design();
    }
    selected(context: Context, entries: List<Entry>): DemandIndex {
        design();
    }
    admit(this: mut<Discovery>, context: Context, first: uint32): boolean {
        design();
    }

    driver(this: mut<Discovery>, context: Context, entries: List<Entry>, executor: Reached, outside: Outside): boolean {
        design();
    }

    roots(this: mut<Discovery>, context: Context, entries: List<Entry>): void {
        design();
    }

    /** [lld]
     * Close code demand over launches and calls. Separately follow fixed captures of reached
     * device environments through their checked bindings. Intern each distinct environment
     * once, before descending to its fields. Keep the same capture order and modes even when
     * no device calls a captured function. Include required field types without selecting
     * bodies, effects or callees solely for layout. Include the closure
     * identity and field types even when the only construction is on a
     * host and the only use is on a device. No target decides which fields survive.
     */
    kernels(this: mut<Discovery>, context: Context, selected: mut<SelectedKernels>): void {
        design();
    }
}
