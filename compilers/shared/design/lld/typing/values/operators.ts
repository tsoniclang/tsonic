/** [lld]
 * Owns: Arithmetic, comparison, negation and policy selection
 * For a known scalar pair ask the ordinary binary operation for its domain and result. Both
 * number operands must have the same type. Two strings admit addition. Preserve the known
 * divisor and failure facts. A bound by itself supplies neither a domain nor a literal type.
 * Excludes: Machine arithmetic
 * Supply scalarChoices with the scoped operand. Restrict to numeric domains for arithmetic and check
 * every remaining choice. A concrete scalar uses the same operation checks. A slot request uses the
 * ordinary member path.
 * For equality or inequality of the same refinement select the comparison
 * of its base. Establish that identity before choosing the comparison.
 * No numeric context, arithmetic operation or ordering follows from it.
 * On equal subjects satisfying a base condition, select equality at
 * the closed underlying scalar. No choice of an overload on the subject
 * is implied. Only an explicit base read admits scalar operations.
 */

import { design } from "../../design.js";
import type { WrappingOperator } from "../../names/declarations/core.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type BinaryOperator, type UnaryOperator } from "../../syntax/tokens/operation-roles.js";
import { type NumericOperator } from "../../syntax/tokens/operators.js";
import type { NumericBits } from "../../platform/bits.js";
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

export function secondType(context: Context, operator: NumericOperator, first: TypeId): TypeId {
    design();
}

export class ArithmeticRequest implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly operator: NumericOperator | WrappingOperator;
    readonly expected: Expectation;

    constructor(node: NodeId, operator: NumericOperator | WrappingOperator, expected: Expectation) {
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

export function canFail(context: Context, operation: SelectedOperation, right: NumericBits | null): boolean {
    design();
}

/** [lld]
 * For a wrapping declaration require one integer domain or one finite all-integer
 * parameter. Reject a mixed pair, float, user slot or bad exponent. Keep the declaration
 * in an OpenOperation or select NumericOperation.wrapping now. For ordinary arithmetic
 * use NumericOperation.select after normal operator resolution. Negation of an operand
 * is distinct from forming the signed minimum literal.
 * On a missing arithmetic capability for an open operand, identify the type and operator.
 * A parameter can ask for the capability. A bound on the arguments of a constructor
 * does not promise the operation on the applied type.
 */
export function arithmetic(
    context: Context,
    request: ArithmeticRequest,
    left: TypedExpression,
    right: TypedExpression | null,
    reports: mut<Reports>,
): SelectedOperation | null {
    design();
}
