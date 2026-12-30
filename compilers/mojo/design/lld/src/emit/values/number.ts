/** [lld]
 * Owns: Render the selected operation, domain and arithmetic policy.
 * Excludes: Recovering an operator from a proof instruction or inferring a conversion.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { type NumericDomain } from "@names/declarations/standard";
import { type mut } from "@platform/core";
import { type NumericOperation, type NumericConversion, type Relation } from "@types/domains/operators";
import { type RuntimeName } from "../../runtime/catalog.js";
import { type BinaryOperator } from "../../tree/operator.js";
import type { Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function relation(relation: Relation): BinaryOperator {
    design();
}

export function typed(link: mut<Link>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    design();
}

export function typedAs(link: mut<Link>, type: Id<Type>, value: ExpressionId): ExpressionId {
    design();
}

export function operands(
    link: mut<Link>,
    domain: NumericDomain,
    operator: BinaryOperator,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    design();
}

export function arithmetic(
    link: mut<Link>,
    operation: NumericOperation,
    left: ExpressionId,
    right: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    design();
}

export function single(link: mut<Link>, operation: NumericOperation, operand: ExpressionId): ExpressionId {
    design();
}

export function checked(
    link: mut<Link>,
    name: RuntimeName,
    to: NumericDomain,
    value: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    design();
}

export function convert(
    link: mut<Link>,
    conversion: NumericConversion,
    operand: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    design();
}
