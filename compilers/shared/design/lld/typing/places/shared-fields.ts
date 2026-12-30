/** [lld]
 * Owns: has on an observed expression and lookup of fields of a narrowed place.
 * Evaluate once. Ask prove for each still possible arm. Retain both alternatives
 * for an undecided arm, preserve the test site, and reject invalid predicates.
 * Record the positive condition against the observed place only, with the precise
 * surviving alternatives on both edges. Known answers in the definition fail SHAPE01.
 * Use SHAPE02 for an identity test. A stable place reads its facts through the same
 * condition view as the body. Reassignment or exclusive access kills the evidence.
 * Excludes: checking claim suppliers or teaching the whole type of another value
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Partition, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, ConditionTest } from "../rows/expressions.js";

export class Asked implements ImplicitlyCopyable {
    readonly annotation: NodeId;
    readonly predicate: TypeId;

    constructor(annotation: NodeId, predicate: TypeId) {
        design();
    }
}

export class Partitioned implements ImplicitlyCopyable {
    readonly split: Partition;
    readonly test: ConditionTest;

    constructor(split: Partition, test: ConditionTest) {
        design();
    }
}

export function conditionTest(
    context: mut<Context>,
    rows: mut<TypedRows>,
    subject: ExpressionId,
    asked: Asked,
    reports: mut<Reports>,
): Partitioned | null {
    design();
}

export class WrittenField implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly name: NodeId;

    constructor(node: NodeId, name: NodeId) {
        design();
    }
}

export function sharedField(
    context: mut<Context>,
    rows: mut<TypedRows>,
    written: WrittenField,
    base: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}
