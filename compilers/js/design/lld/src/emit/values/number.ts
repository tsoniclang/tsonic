import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { NumericOperation, NumericConversion, Relation } from "@types/domains/operators";
import { IdList } from "@base/identity/list";
import { type NumericDomain } from "@names/declarations/standard";
import { type NumericOperator } from "@syntax/tokens/operators";
import { NumericBits } from "@platform/bits";
import { type mut } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import { type BinaryOperator } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { FaultSite, Frame } from "../frame/frame.js";

export function signed(domain: NumericDomain): boolean {
    design();
}

export function require128(link: mut<Link>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    design();
}

export function wideLiteral(tree: mut<Tree>, domain: NumericDomain, bits: NumericBits): ExpressionId {
    design();
}

export function appendLimits(tree: mut<Tree>, domain: NumericDomain, inputs: mut<IdList<Expression>>): void {
    design();
}

export function symbol(operator: NumericOperator): BinaryOperator {
    design();
}

export function relation(relation: Relation): BinaryOperator {
    design();
}

export function wrap(tree: mut<Tree>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Apply width, signedness and the selected binary policy after both operands. */
export function arithmetic(
    frame: mut<Frame>,
    operation: NumericOperation,
    left: ExpressionId,
    right: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    design();
}

/** [lld] Apply the unary numeric operation in its closed domain. */
export function single(frame: mut<Frame>, operation: NumericOperation, operand: ExpressionId): ExpressionId {
    design();
}

/** [lld] Preserve the selected conversion policy and fault range. */
export function convert(
    frame: mut<Frame>,
    conversion: NumericConversion,
    value: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    design();
}
