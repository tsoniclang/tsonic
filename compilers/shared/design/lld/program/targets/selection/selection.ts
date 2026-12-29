/** [lld]
 * Owns: Resolve entry requests and construct one selection
 * Excludes: Choosing the public platform facade
 */

import type { Domain, SelectedBody } from "../control/bodies.js";
import { design } from "../../../design.js";
import type { Requirement } from "../../../core/storage/layout.js";
import { Driver } from "../../rows/driver.js";
import { Id } from "../../../base/identity/id.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import type { ModuleId } from "../../../source/project.js";
import { LoanFlow } from "../../loans/flow.js";
import { BodyList } from "../../rows/body-list.js";
import { Entry } from "../../rows/boundary.js";
import { type Assembly, type Program, type SourceSite } from "../../rows/program.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { Outside } from "../../types/outside.js";
import { TypeContents } from "../../types/type-contents.js";
import { TypeNames } from "../../types/public-names.js";
import type { Demand, DemandIndex } from "../../rows/demand.js";
import { Dispatch } from "./dispatch.js";
import { SelectedEnds } from "./ends.js";
import { Failures } from "./failures.js";
import { SelectedKernels } from "./demand.js";

export type { Entry } from "../../rows/boundary.js";
export type { Demand, Subject, Source } from "../../rows/demand.js";
export type { SelectedKernels } from "./demand.js";

export class ById implements ImplicitlyCopyable {
    readonly entry: Id<Entry>;
    constructor(entry: Id<Entry>) {
        design();
    }
}

export class ByName implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    constructor(root: ModuleId, name: string) {
        design();
    }
}

export type Choice = ById | ByName;

export class SelectionIssue implements ImplicitlyCopyable {
    // Only an entry lookup has a choice position. A demand failure belongs
    // to the requesting package call, with the failed operation related.
    readonly position: uint32 | null;
    readonly reason: string;

    readonly site: SourceSite | null;
    readonly related: SourceSite | null;

    constructor(position: uint32 | null, reason: string, site: SourceSite | null, related: SourceSite | null) {
        design();
    }
}

export class Selection {
    readonly entries: List<Entry>;
    readonly demand: List<Demand>;
    readonly index: DemandIndex;
    readonly contents: TypeContents;
    readonly bodies: BodyList;
    readonly loans: LoanFlow;
    readonly outside: Outside;
    readonly dispatch: Dispatch;
    readonly failures: Failures;
    readonly ends: SelectedEnds;
    readonly names: TypeNames;
    readonly kernels: SelectedKernels;
    readonly attributes: List<uint32>;

    readonly issue: SelectionIssue | null;
    readonly driver: Driver;

    /** [lld]
     * Borrow the program read-only. After the last demand round fixes dispatch,
     * ends, failures, loans and executor needs, publish each reached host body
     * and each admitted device body once. Use the device instances to check
     * that each device choice is unambiguous. Allocate from assembly.stamps
     * before each domain build. A failure consumes its stamp, records the
     * located issue and withholds the whole selection. Retain no assembly loan.
     * Reject unreached pairs. Repeated reads of a valid pair preserve identity.
     */
    constructor(assembly: mut<Assembly>, entries: owned<List<Entry>>) {
        design();
    }

    /** [lld] Lend the reached body only after validating coverage in the requested domain. */
    body(number: uint32, domain: Domain): borrow<SelectedBody, this> {
        design();
    }

    // Follow the same first-demand chain as for a missing job supplier or driver.
    providerIssue(program: Program, demand: Demand, reason: string): SelectionIssue {
        design();
    }

    // Includes calls and cleanup. An executor loan alone does not tie a body to the program thread.
    needsProgramThread(body: uint32): boolean {
        design();
    }
    needsExecutor(body: uint32): boolean {
        design();
    }
    needsExecutorValue(type: TypeId): boolean {
        design();
    }
    needsExecutorRequirement(id: Id<Requirement>): boolean {
        design();
    }
    needsExecutorRelease(type: TypeId): boolean {
        design();
    }
    indirectCaller(body: uint32): boolean {
        design();
    }
    endWork(type: TypeId): boolean {
        design();
    }
    environmentFree(type: TypeId): boolean {
        design();
    }
    hasDuty(type: TypeId): boolean {
        design();
    }
}

/** [lld]
 * Resolve entries against assembly.program and check publication before
 * returning success. Every later selection advances the same project counter.
 * Test builders pass their body counter into Assembly just as compile does.
 * Two selections must reject each other's references and produce identical
 * semantic output after removing private owner numbers.
 */
export function select(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    design();
}
