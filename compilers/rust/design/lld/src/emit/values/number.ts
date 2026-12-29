/** [lld]
 * Owns: Native Rust scalar arithmetic and conversions.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { NumericOperation, NumericConversion } from "@types/domains/operators";
import { type Relation } from "@types/domains/operators";
import { type BinaryOperator } from "../../tree/operator.js";

/** [lld] Perform the selected packed width adjustment at the field boundary. */
export function fieldWidth(tree: mut<Tree>, value: Id<Expression>, signed: boolean, store: boolean): Id<Expression> {
    design();
}

/** [lld] Preserve comparison domain and signedness. */
export function relation(which: Relation): BinaryOperator {
    design();
}

/** [lld] Choose the Rust numeric operator for the closed scalar operation. */
export function arithmetic(row: NumericOperation): BinaryOperator | null {
    design();
}

/** [lld] Choose an exact native scalar operator or wrapping method. Emit division and shift checks under the selected outcome. */
export function checked(
    tree: mut<Tree>,
    row: NumericOperation,
    left: Id<Expression>,
    right: Id<Expression>,
    place: string,
): Id<Expression> | null {
    design();
}

/** [lld] Select the native unary operation and input width. */
export function single(tree: mut<Tree>, row: NumericOperation, value: Id<Expression>): Id<Expression> {
    design();
}

/** [lld] Emit the selected check before a conversion that would saturate or truncate differently. */
export function convert(
    tree: mut<Tree>,
    row: NumericConversion,
    value: Id<Expression>,
    place: string,
    fails: boolean,
): Id<Expression> | null {
    design();
}

/** [lld] Preserve unsigned shift semantics at the chosen width. */
export function logicalRight(
    tree: mut<Tree>,
    row: NumericOperation,
    left: Id<Expression>,
    right: Id<Expression>,
): Id<Expression> {
    design();
}
