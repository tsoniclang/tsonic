/** [lld]
 * Owns: Schedule open bodies and their proofs by declaration, including recursive groups
 * Each nonempty proof group reserves the plain launch wrapper in its own instance table when the project
 * supplies wrappers. Specialization relocates that call like every other application. Selection decides
 * whether the job needs a fresh executor.
 * Excludes: Forming a substitution
 */

import type { DriverSource } from "../../source/project.js";
import { design } from "../../design.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Requests } from "./requests.js";
import { RefusedSource, Sources } from "./sources.js";
import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { type BodyId, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Range, Template } from "../../instances/template.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Effects } from "../../verify/effects/effects.js";
import { Threads, type ThreadTie } from "../../verify/obligations/threads.js";
import { Demand } from "../applications/demand.js";
import { ApplicationOutput, Shared } from "../applications/instantiate.js";
import { Pending, type Projected } from "../applications/pending.js";

/** [lld] Temporary work for one template group. The completed Proof never holds the project allocator. */
class ProofWork {
    /** [lld] Use this source for ordinary definitions, required operands and every retained template body. */
    stamps: mut<BodyStamps, stamps>;

    operands: Requests;
    pending: Pending;
    roots: IdList<InstanceKey>;
    ranges: Arena<Range>;

    /** [lld] Borrow through the end of this group's verification and initial selection only. */
    constructor(stamps: mut<BodyStamps>) {
        design();
    }
}

export class Reach {
    readonly reason: ThreadTie | null;
    readonly calls: IdList<InstanceKey>;

    constructor(reason: ThreadTie | null, calls: owned<IdList<InstanceKey>>) {
        design();
    }
}

export class Proof {
    bodies: Arena<Template>;
    shared: Shared;
    threads: Threads;

    constructor() {
        design();
    }

    /** [lld] The effects solved for this proof's symbolic applications. Only the settled proof retains them. */
    effects(): borrow<Effects, this> {
        design();
    }

    root(id: DeclarationId): InstanceId {
        design();
    }

    reach(start: BodyId): Reach {
        design();
    }

    operand(node: NodeId): borrow<Template, this> {
        design();
    }

    template(id: DeclarationId): borrow<Template, this> {
        design();
    }

    /**
     * [lld] Pair shared.constants with work.stamps when collecting definitions or lowering required operands.
     * After the group check consume each GroupCode with templatePart, then construct Template from the surviving
     * part, original range and types. Keep the temporary paths only for later selection.
     */
    prove(
        this: mut<Proof>,
        headers: mut<Headers>,
        group: mut<Demand>,
        work: mut<ProofWork>,
        sources: mut<Sources>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}

export class Templates {
    sources: Sources;

    constructor(driver: DriverSource | null) {
        design();
    }

    has(id: DeclarationId): boolean {
        design();
    }

    forget(this: mut<Templates>): void {
        design();
    }

    retain(this: mut<Templates>, saving: boolean): void {
        design();
    }

    /** [lld] Run the group's ProofWork with the assembly's source, including when proof stops early.
     * Check the exact number of final groups before collection can request auxiliary proofs. */
    prove(
        this: mut<Templates>,
        bindings: Bindings,
        headers: mut<Headers>,
        group: mut<Demand>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        design();
    }

    /** [lld] Require one settled group containing every generic definition with a body.
     * Require every generic root to belong to group zero and to name its own symbolic declaration.
     * Later proofs have independent indices. False only for an empty final group. */
    hasFinalProof(headers: Headers, group: Demand): boolean {
        design();
    }

    proof(position: uint32): borrow<Proof, this> {
        design();
    }

    at(id: DeclarationId): borrow<Proof, this> {
        design();
    }

    /** [lld] Supply the same source to an on-demand proof. A cache hit alone constructs no body. */
    require(
        this: mut<Templates>,
        bindings: Bindings,
        headers: mut<Headers>,
        id: DeclarationId,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        design();
    }

    /** [lld] A review expansion consumes fresh stamps even when its temporary constants and bodies are discarded. */
    review(
        headers: mut<Headers>,
        demand: mut<Demand>,
        index: uint32,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): void {
        design();
    }

    /** [lld]
     * Use the same arena and stamps for ordinary translation and generic expansion.
     * Keep the same literal index only while appending to the same output constants.
     */
    body(
        this: mut<Templates>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<ApplicationOutput>,
        stamps: mut<BodyStamps>,
        reports: mut<Reports>,
    ): Projected | RefusedSource | null {
        design();
    }
}
