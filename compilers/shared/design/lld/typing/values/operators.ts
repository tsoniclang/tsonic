/** [lld]
 * Owns: Arithmetic, comparison, negation and policy selection
 * For a known scalar pair ask the ordinary binary operation for its domain and result. Both
 * number operands must have the same type. Two strings admit addition. Preserve the known
 * divisor and failure facts. A bound by itself supplies neither a domain nor a literal type.
 * Excludes: Machine arithmetic
 */

import { design } from "../../design.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type BinaryOperator, type UnaryOperator } from "../../syntax/tokens/operation-roles.js";
import { type NumericOperator } from "../../syntax/tokens/operators.js";
import type { NumericBits } from "../../platform/bits.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type SelectedOperation } from "../../types/builtins/open-numbers.js";
import { type Relation } from "../../types/domains/operators.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Context, Expectation } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import type { ExpressionId, TypedExpression } from "../rows/expressions.js";

export function binaryOperator(operator: BinaryOperator): NumericOperator | null {
    design();
}

export function unaryOperator(operator: UnaryOperator): NumericOperator | null {
    design();
}

export function orderedRelation(operator: NumericOperator): Relation | null {
    design();
}

export function secondType(types: Types, operator: NumericOperator, first: TypeId): TypeId {
    design();
}

export class ArithmeticRequest implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly operator: NumericOperator;
    readonly expected: Expectation;

    constructor(node: NodeId, operator: NumericOperator, expected: Expectation) {
        design();
    }
}

export function shiftInRange(
    context: Context,
    operation: SelectedOperation,
    rows: TypedRows,
    site: NodeId,
    right: ExpressionId,
): Finding | null {
    design();
}

export function canFail(types: Types, operation: SelectedOperation, right: NumericBits | null): boolean {
    design();
}

export function arithmetic(
    context: Context,
    request: ArithmeticRequest,
    left: TypedExpression,
    right: TypedExpression | null,
    reports: mut<Reports>,
): SelectedOperation | null {
    design();
}
