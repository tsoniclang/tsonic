/** [lld]
 * Owns: the closed instances that a set of definitions needs, for a private group and for the rounds
 * Must not: keep one of them
 */

import { design } from "../../design.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import { Arena } from "../../base/identity/arena.js";
import type { EvaluationTarget } from "../../core/operations/call.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Demand, Followed } from "../applications/demand.js";
import type { Applied } from "../templates/requests.js";
import type { Templates } from "../templates/templates.js";

/** [lld] Reborrow the template cache and its project counter for one search round. */
export class SearchInputs {
    /** [lld] Ordinary and generic definitions share the same cache. */
    templates: mut<Templates, templates>;
    /** [lld] Return this loan when the round ends, including a discarded trial. */
    stamps: mut<BodyStamps, stamps>;

    /** [lld] Neither the templates nor their inspection sources retain the loan. */
    constructor(templates: mut<Templates>, stamps: mut<BodyStamps>) {
        design();
    }
}

export class Search {
    demand: origins<Demand, bindings>;
    constants: Arena<Constant>;
    private readonly bindings: borrow<Bindings, bindings>;

    constructor(bindings: Bindings) {
        design();
    }

    resume(this: mut<Search>, followed: owned<Followed>, claimed: uint32): void {
        design();
    }

    claimed(): uint32 {
        design();
    }

    leave(this: owned<Search>): Followed {
        design();
    }

    /** [lld] Use BodyOutput for ordinary translation and pass its counter to each required generic proof. */
    next(this: mut<Search>, headers: mut<Headers>, inputs: mut<SearchInputs>, reports: mut<Reports>): uint32 | null {
        design();
    }

    answer(this: mut<Search>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        design();
    }

    /** [lld] Pass the project counter to Expansion for each fresh application or operand. */
    requests(
        this: mut<Search>,
        headers: mut<Headers>,
        inputs: mut<SearchInputs>,
        application: Applied,
        node: NodeId | null,
        reports: mut<Reports>,
    ): List<EvaluationTarget> | null {
        design();
    }
}
