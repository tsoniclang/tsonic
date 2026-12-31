/** [lld]
 * A header may depend on the selection of a static call before its inputs
 * close. Return an open term to that header. Evaluate closed uses on the same
 * work list as other mandatory questions, keeping each dependency site.
 * Track a pending header once per dependency walk. An intervening constant
 * starts a new walk. Let a repeated constant report its full path (CONST02).
 * Track a mandatory open question by expression across walks. On a repeated
 * question or a cycle of headers within one walk, abandon a speculative step
 * if possible. Otherwise report KIND01 at the circular requirement.
 * A prerequisite replaced by a question leaves the path before the question
 * enters, so the question always schedules its own dependencies.
 * An optional constant value may be unavailable even with a checked
 * initializer. A refused initializer with no checked body still blocks
 * its consumers. Keep its own diagnostic regardless of declaration order.
 * Responsibility: Run the steps, submit each answer once, give up what is only useful, report a cycle and propagate
 *   the original failure
 * Drain one Calculations queue for header and body uses. Wait for each required signature, then
 * demand each reached operand in the ordinary order. Resume the exact suspended header or application
 * after supply. Distinguish an unfinished inferred type, active calculation cycle, effect refusal and
 * reached fault. Reuse only a completed answer under the same closed inputs and evaluation policy.
 * Consume each required check in order. Before using a closed term,
 * settle its typed inputs, including any required type descriptions.
 * A cached answer skips execution only. On a miss enter the term on the
 * current dependency path, verify and evaluate the private group, then
 * supply the fitted boolean and leave the path. Consume a hit and a new
 * answer identically. For requireTrue a false answer fails the use before
 * resuming its dependent. An ordinary value consumer may receive false.
 * On re-entry to an active required term report CONST02 with the cycle.
 * An ordinary recursive evaluator frame is not a new mandatory request.
 * Preserve failure on suspension or refusal. No dependent body, alias
 * result or layout may be published with an outstanding required check.
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { Bodies } from "../search/bodies.js";
import type { Initializers } from "../templates/initializers.js";
import type { Intact } from "../rows/intact.js";
import type { Evaluations } from "./outcomes.js";
import { Reached } from "./private.js";
import type { Waiting } from "../search/waiting.js";

export class Order {
    constructor(evaluations: mut<Evaluations>, bodies: mut<Bodies>, inputs: mut<Initializers>) {
        design();
    }

    texts(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        waiting: List<Waiting>,
        reports: mut<Reports>,
    ): Reached | null {
        design();
    }

    // [lld] Service only reached dependencies in the projected application.
    // [lld] No second lexical scan schedules unselected initializer arms.
    // [lld] A closed scalar request must provide a value or a diagnostic.
    drain(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        design();
    }

    headers(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        design();
    }

    further(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        first: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    types(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        intact: Intact | null,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    initializers(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        design();
    }

    followedHelpers(): IdList<Declaration> {
        design();
    }

    select(this: mut<Order>, bindings: Bindings, headers: Headers): void {
        design();
    }

    functions(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        design();
    }

    follow(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        roots: IdList<Declaration>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
