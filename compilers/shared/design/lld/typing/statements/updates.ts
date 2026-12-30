/** [lld]
 * Owns: A compound write through an arithmetic operation or a declared operator
 * Use the same operator requirement as the binary expression. Check storage of its actual
 * result in the original place. Evaluate the location once, read, evaluate the right input
 * and store only after success. Keep the exclusive reservation through the write.
 * Excludes: A plain assignment
 * Record the same Requirement as an ordinary call. Do not introduce a compound-only target or a
 * second arithmetic promise.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type AssignmentOperator } from "../../syntax/tokens/operation-roles.js";
import { type NumericOperator } from "../../syntax/tokens/operators.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Combine, Extend, Update } from "../rows/statements.js";

export function compound(role: AssignmentOperator): NumericOperator {
    design();
}

export class CompoundWrite implements ImplicitlyCopyable {
    constructor(node: NodeId, target: NodeId, source: NodeId, place: ExpressionId, operator: NumericOperator) {
        design();
    }

    check(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): Update | Extend | Combine | null {
        design();
    }
}
