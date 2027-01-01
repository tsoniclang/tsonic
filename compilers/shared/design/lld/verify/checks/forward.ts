/** [lld]
 * Owns: One walk along control: joins, rounds of loops, ends of scopes, and protected regions
 * A written requirement with a joined failure has a failed successor as well as its ordinary completion. Keep its operation, scope and existing failure, handler and finalizer machinery.
 * Excludes: Decisions of a rule
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Facts } from "../../flow/facts.js";
import type { Merge } from "../../flow/paths.js";
import { type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Conditions } from "../places/conditions.js";
import type { Course } from "../effects/course.js";
import { Outcome } from "../../core/bodies/verified.js";
import { Points } from "../state/recording.js";
import type { Rule } from "../effects/rule.js";

export class Forward<K, V> {
    facts: Facts<K, V>;
    outcomes: List<Outcome>;

    constructor(body: Body, conditions: Conditions, predecessors: boolean) {
        design();
    }

    takePoints(this: owned<Forward<K, V>>): Points {
        design();
    }

    outcome(operation: OperationId): Outcome {
        design();
    }

    run<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
