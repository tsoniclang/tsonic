/** [lld]
 * Owns: the closed instances that a set of definitions needs, for a private group and for the rounds
 * Must not: keep one of them
 */

import { design } from "../../design.js";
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

    next(this: mut<Search>, headers: mut<Headers>, templates: mut<Templates>, reports: mut<Reports>): uint32 | null {
        design();
    }

    answer(this: mut<Search>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        design();
    }

    requests(
        this: mut<Search>,
        headers: mut<Headers>,
        templates: Templates,
        application: Applied,
        node: NodeId | null,
        reports: mut<Reports>,
    ): List<EvaluationTarget> | null {
        design();
    }
}
