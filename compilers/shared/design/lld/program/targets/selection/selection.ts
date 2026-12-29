/** [lld]
 * Owns: Resolve entry requests and construct one selection
 * Excludes: Choosing the public platform facade
 */

import type { Domain, SelectedBody } from "../control/bodies.js";
import { design } from "../../../design.js";
import type { Requirement } from "../../../core/storage/layout.js";
import { Driver } from "../../rows/driver.js";
import { Id } from "../../../base/identity/id.js";
import { type ImplicitlyCopyable, type owned, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import type { ModuleId } from "../../../source/project.js";
import { LoanFlow } from "../../loans/flow.js";
import { BodyList } from "../../rows/body-list.js";
import { Entry } from "../../rows/boundary.js";
import { type Program, type SourceSite } from "../../rows/program.js";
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

    constructor(program: Program, entries: owned<List<Entry>>) {
        design();
    }

    // The selected number must be reached in this domain. A failed coverage
    // check withholds the selection before any writer can request its body.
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

export function select(program: Program, choices: List<Choice>): Selection | SelectionIssue {
    design();
}
