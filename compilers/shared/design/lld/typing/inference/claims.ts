/** [lld]
 * Owns: What the claims of an argument, or of a type that was found for a bounded parameter, say about open parameters
 * In the existing round for claims, defer an operator question until both operand types are
 * known. Match the unique result with the output term using the ordinary type equations.
 * Revisit a deferred question only when a missing input becomes known. A result conflict fails
 * this candidate. An unresolved cycle gives no equation. Charge the work to the attempt.
 * Excludes: Whether a claim is right, in which choice it is asked
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import { type Slots } from "./equations.js";

export class Question implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    readonly type: TypeId;
    readonly site: NodeId;

    constructor(pattern: TypeId, type: TypeId, site: NodeId) {
        design();
    }
}

export function canAsk(context: mut<Context>, call: PartialCall, site: NodeId, reports: mut<Reports>): boolean {
    design();
}

export class Answers {
    found: List<Question>;
    open: IdList<Node>;

    constructor() {
        design();
    }

    ask(this: mut<Answers>, context: mut<Context>, slots: Slots, question: Question, reports: mut<Reports>): void {
        design();
    }
}
