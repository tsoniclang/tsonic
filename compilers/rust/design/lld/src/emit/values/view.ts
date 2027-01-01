/** [lld]
 * Owns: Native interface views.
 * Distinguish a borrowed call result from an owned arm that needs storage outside a choice.
 * If one retained choice edge computes an owner, reserve a home outside the branch before lending it. Keep a reference edge intact.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Use } from "@program/targets/control/events";
import type { IfValue } from "../../tree/expression.js";
import type { Cast, Coalesce, Conditional } from "@core/bodies/expressions";

/** [lld]
 * One arm of a choice can lend its value while the other owns it. Mark the owner, so that it is saved before the choice and lent.
 */
export function lendArms(frame: mut<Frame>, node: Conditional<Use>): void {
    design();
}

/** [lld]
 * Preserve an acquired optional result in its stored form, even for a subsequent test.
 * The present arm of a coalescing read lends from either a stored view or a converted owner. An owned fallback
 * gets a name in its arm and is lent. A nullable enumeration uses its payload mapping for every tag. A fallback that can be null as well keeps its Option: a stored view of it stands as it is, and an
 * owned one is lent through as_ref. Otherwise the value is unchanged.
 */
export function lentFallback(
    frame: mut<Frame>,
    page: Source,
    consumer: Use,
    node: Coalesce<Use>,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld]
 * Build the choice. Both arms have one form: a loan as soon as one of them is a loan. An owned arm without a saved owner gets
 * a name before the choice.
 */
export function sameForm(
    frame: mut<Frame>,
    page: Source,
    node: Conditional<Use>,
    type: TypeId,
    arms: IfValue,
): ExpressionId {
    design();
}

/** [lld] Wrap or project the selected representation. Keep the required backing and no longer lifetime. */
export function view(frame: mut<Frame>, page: Source, row: Cast<Use>, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Select the observed left value for coalescence. Preserve a whole optional address on both branches when the consumer reads that representation. Otherwise take a saved owner, use the ordinary union conversion to own a borrowed payload, or make the required view. */
export function coalesceTest(
    frame: mut<Frame>,
    page: Source,
    consumer: Use,
    node: Coalesce<Use>,
    left: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] A whole-enum branch borrows its original place. Extend the storage of a computed owner beyond the branch. */
export function wholeArm(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId, target: TypeId): ExpressionId {
    design();
}
