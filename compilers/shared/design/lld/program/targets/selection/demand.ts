/** [lld]
 * Owns: Close selected uses and keep their reasons, homes and first sites
 *   and select the frame for retained starts and either form of background handoff
 *   and request report only for a reached core Background statement
 * Excludes: Loading native providers
 */

import { design } from "../../../design.js";
import { Jobs } from "./jobs.js";
import { IdList } from "../../../base/identity/list.js";
import { type mut, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import type { Entry } from "../../rows/boundary.js";
import { Demand, DemandIndex } from "../../rows/demand.js";
import type { KernelInstance, KernelLaunch } from "../../rows/kernels.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import type { Reached } from "./invocations.js";
import { type Context, Requests } from "./cycles.js";

export class SelectedKernels {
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

    /** [lld] Translate a launch entry or a nested call's kernel instance to the selected device number. */
    deviceNumber(index: uint32): uint32 {
        design();
    }
}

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

    kernels(this: mut<Discovery>, context: Context, selected: mut<SelectedKernels>): void {
        design();
    }
}
