/** [lld]
 * Owns: Resolve entry requests and close reachability before publishing selected bodies
 * Report Missing driver worker at the selected submission when its supplier requires the absent worker entry.
 * Excludes: Choosing the public platform facade
 */

import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Input } from "../../../core/storage/signature.js";
import type { ExternalId } from "../../../core/storage/key.js";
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
import { type Program, type SourceSite } from "../../rows/program.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { Outside } from "../../types/outside.js";
import { TypeContents } from "../../types/type-contents.js";
import { TypeNames } from "../../types/public-names.js";
import type { Demand, DemandIndex } from "../../rows/demand.js";
import type { StorageUses } from "./storage.js";
import { Dispatch } from "./dispatch.js";
import { SelectedEnds } from "./ends.js";
import { Failures } from "./failures.js";
import { SelectedKernels } from "./demand.js";

/** [lld] Select by the existing application entry position. */
export class ById implements ImplicitlyCopyable {
    /** [lld] The requested program entry. */
    readonly entry: Id<Entry>;
    constructor(entry: Id<Entry>) {
        design();
    }
}

/** [lld] Resolve one library name in its specified root. */
export class ByName implements ImplicitlyCopyable {
    /** [lld] Root module of this library. */
    readonly root: ModuleId;
    /** [lld] Exact exported spelling. */
    readonly name: string;
    constructor(root: ModuleId, name: owned<string>) {
        design();
    }
}

/** [lld] Disjoint supported forms of entry request. */
export type Choice = ById | ByName;

/** [lld] Locate an invalid request or unsatisfied demand before exposing any body. */
export class SelectionIssue implements ImplicitlyCopyable {
    // Only an entry lookup has a choice position. A demand failure belongs
    // to the requesting package call, with the failed operation related.
    /** [lld] Index of the invalid entry choice when applicable. */
    readonly position: uint32 | null;
    /** [lld] Reason the selection cannot be delivered. */
    readonly reason: string;

    /** [lld] Requesting site when one exists. */
    readonly site: SourceSite | null;
    /** [lld] Corresponding failed operation, when distinct. */
    readonly related: SourceSite | null;

    constructor(position: uint32 | null, reason: owned<string>, site: SourceSite | null, related: SourceSite | null) {
        design();
    }
}

/** [lld]
 * Close the lifetime of loans once per selection. Mark the outside node,
 * every field, each selected result and the captures of task and generator
 * bodies. A loan carried to another step must also outlive its origin.
 * Mark each selected frame's ready and outstanding slots, live roots,
 * indices and supporting backings as suspended. Propagate escape from
 * all these destinations towards origins over every selected loan edge.
 * Keep suspension local to the actual frame slots. Equal constants and
 * independent occurrences need not have the same lifetime.
 */
export class LoanLifetimes {
    constructor(program: Program, bodies: BodyList, index: DemandIndex, loans: LoanFlow) {
        design();
    }

    /** [lld] The node itself occurs in a selected suspension frame. */
    suspended(node: uint32): boolean {
        design();
    }

    /** [lld] A loan from this node can leave the step that made it. */
    escapes(node: uint32): boolean {
        design();
    }
}

/** [lld] One owner for all demand, target, effect and support decisions. Never reads published bodies. */
export class Facts {
    /** [lld] Map an instance rank to the original number. Preserve other body numbers. */
    publicationOrder(rank: uint32): uint32 {
        design();
    }

    /** [lld] Record the final proof for a distinct instance input only in the acyclic prefix. */
    recordRead(this: mut<Facts>, rank: uint32, input: Id<Input>): void {
        design();
    }

    /** [lld] False until the selected callee has proved this exact formal read only. */
    readsInput(input: Id<Input>): boolean {
        design();
    }

    /** [lld] Resolved entry points in caller order. */
    readonly entries: List<Entry>;
    /** [lld] Closed demand chain, including implicit requests. */
    readonly demand: List<Demand>;
    /** [lld] Reached subjects and dispatch chosen for each invocation. */
    readonly index: DemandIndex;
    /** [lld] Selected type contents used to close duties. */
    readonly contents: TypeContents;
    /** [lld] Number functions and closures once in the frozen program. */
    readonly bodies: BodyList;
    /** [lld] Selected invocation and result loan flow. */
    readonly loans: LoanFlow;
    /** [lld] Shared frame membership and escape of selected loans. */
    readonly lifetimes: LoanLifetimes;
    /** [lld] Types reaching the native boundary. */
    readonly outside: Outside;
    /** [lld] Selected implementations for each reachable receiver. */
    readonly dispatch: Dispatch;
    /** [lld] Close storage once after loan flow and before selection of ends and failure paths. */
    readonly storage: StorageUses;
    /** [lld] Local and escaping failure answers. */
    readonly failures: Failures;
    /** [lld] Observable end effects under this demand. */
    readonly ends: SelectedEnds;
    /** [lld] Public names for types in the selected set. */
    readonly names: TypeNames;
    /** [lld] Selected device entries with their execution domains. */
    readonly kernels: SelectedKernels;
    /** [lld] Selected declaration attributes. */
    readonly attributes: List<uint32>;

    /** [lld] First failed reachability obligation, if any. */
    readonly issue: SelectionIssue | null;
    /** [lld] Host execution facilities actually required. */
    readonly driver: Driver;

    /** [lld] Close demand including cleanup, callbacks, device reachability and executor needs. */
    /** [lld] Keep presence observations required only by explicit frame storage. */
    readonly explicitFrames: boolean;

    constructor(program: Program, entries: owned<List<Entry>>, explicitFrames: boolean) {
        design();
    }

    // Follow the same first-demand chain as for a missing job supplier or driver.
    /** [lld] Follow the demand chain back to the originating call. */
    providerIssue(program: Program, demand: Demand, reason: string): SelectionIssue {
        design();
    }

    // Includes calls and cleanup. An executor loan alone does not tie a body to the program thread.
    /** [lld] Include actual call and end dependencies on the program thread. */
    needsProgramThread(body: uint32): boolean {
        design();
    }
    /** [lld] Include direct and transitive executor demand for this body. */
    needsExecutor(body: uint32): boolean {
        design();
    }
    /** [lld] Executor required when invoking this callable type. */
    needsExecutorValue(type: TypeId): boolean {
        design();
    }
    /** [lld] Whether invoking the selected external needs the caller executor, including callbacks and owned releases. A callback with its own executor supplies that context. The native signature still follows the external contract alone. */
    needsExecutorExternal(id: ExternalId): boolean {
        design();
    }
    /** [lld] Executor required by this interface requirement. */
    needsExecutorRequirement(id: Id<Requirement>): boolean {
        design();
    }
    /** [lld] Executor required by this type’s selected end. */
    needsExecutorRelease(type: TypeId): boolean {
        design();
    }
    /** [lld] The body participates in indirect invocation. */
    indirectCaller(body: uint32): boolean {
        design();
    }
    /** [lld] Selected observable work when this type ends. */
    endWork(type: TypeId): boolean {
        design();
    }
    /** [lld] Selected closures of this type need no environment. */
    environmentFree(type: TypeId): boolean {
        design();
    }
    /** [lld] A selected value of this type can require an end. */
    hasDuty(type: TypeId): boolean {
        design();
    }
}

/** [lld] Resolve each application or library entry once in request order, rejecting ambiguity and repeats. */
export function entriesOf(program: Program, choices: List<Choice>): List<Entry> | SelectionIssue {
    design();
}

/** [lld] Return one mark per loan node, one for the outside node, each entry input and every field provided by outside code. */
export function loanBoundaries(program: Program, selected: Facts): Uint32Vector {
    design();
}
