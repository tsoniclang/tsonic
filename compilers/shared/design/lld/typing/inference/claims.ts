/** [lld]
 * Owns: mapping one proof answer into the current inference equations.
 * Ask only when a projection key is complete. Use the normalized subject, full
 * predicate and visible evidence of this trial. Unify determined outputs, never
 * select by result. For a slot require both inputs before asking about the output.
 * Suspend on a missing input and retry on progress. Preserve both conflict sites.
 * Keep the conflicting claim spans from the proof in this round only. With no
 * claim locations available, retain the operand of the failed projection.
 * A failed or invalid attempt contributes no solution to another candidate.
 * Excludes: independently collecting witnesses, deciding a proof or ranking a call.
 */

import { design } from "../../design.js";
import type { Span } from "../../source/span.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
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
    open: List<Span>;

    constructor() {
        design();
    }

    // [lld] A predicate on an already solved argument. Suspend on missing
    // [lld] keys, keep only answers independent of the selected result.
    predicate(
        this: mut<Answers>,
        context: mut<Context>,
        slots: Slots,
        question: Question,
        reports: mut<Reports>,
    ): void {
        design();
    }

    ask(this: mut<Answers>, context: mut<Context>, slots: Slots, question: Question, reports: mut<Reports>): void {
        design();
    }
}
