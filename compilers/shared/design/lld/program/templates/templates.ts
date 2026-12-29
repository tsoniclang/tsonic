/** [lld]
 * Owns: Schedule open bodies and their proofs by declaration, including recursive groups
 * Each nonempty proof group reserves the plain launch wrapper in its own instance table when the project
 * supplies wrappers. Specialization relocates that call like every other application. Selection decides
 * whether the job needs a fresh executor.
 * Excludes: Forming a substitution
 */

import type { DriverSource } from "../../source/project.js";
import { design } from "../../design.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Requests } from "./requests.js";
import { Sources } from "./sources.js";
import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import type { Constant } from "../../core/storage/constant.js";
import { type BodyId, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Range, Template } from "../../instances/template.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Threads, type ThreadTie } from "../../verify/obligations/threads.js";
import { Demand } from "../applications/demand.js";
import { Shared } from "../applications/instantiate.js";
import { Pending, type Projected } from "../applications/pending.js";

class ProofWork {
    operands: Requests;
    pending: Pending;
    roots: IdList<InstanceKey>;
    ranges: Arena<Range>;

    constructor() {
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

    prove(this: mut<Templates>, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
        design();
    }

    proof(position: uint32): borrow<Proof, this> {
        design();
    }

    at(id: DeclarationId): borrow<Proof, this> {
        design();
    }

    require(
        this: mut<Templates>,
        bindings: Bindings,
        headers: mut<Headers>,
        id: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    review(headers: mut<Headers>, demand: mut<Demand>, index: uint32, reports: mut<Reports>): void {
        design();
    }

    body(
        this: mut<Templates>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        index: uint32,
        output: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ): Projected | null {
        design();
    }
}
