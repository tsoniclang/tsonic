import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { NumericOperation, NumericConversion, Relation } from "@types/domains/operators";
import { type NumericDomain } from "@names/declarations/standard";
import { type NumericOperator } from "@syntax/tokens/operators";
import { NumericBits } from "@platform/bits";
import { type mut } from "@platform/core";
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

export function symbol(operator: NumericOperator): BinaryOperator {
    design();
}

export function relation(relation: Relation): BinaryOperator {
    design();
}

export function wrap(tree: mut<Tree>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Apply width, signedness and the selected binary policy after both operands. Elide a redundant remainder sign correction only under immediate integer coercion. A low mask already clears the sign bit of uint32. */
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
/** [lld] Convert once to BigInt when the integer destination includes every source value. Retain the low-bit operation for a narrowing or possible sign change. */
export function convert(
    frame: mut<Frame>,
    conversion: NumericConversion,
    value: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    design();
}

/** [lld] Reduce a wide sum, difference or product and keep its exact expression in Frame.exact. */
function reduced(frame: mut<Frame>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The operand of a sum or difference without its own last reduction. The outer reduction gives the same number. A product keeps the reduction of its operands. */
function exact(frame: Frame, value: ExpressionId): ExpressionId {
    design();
}
