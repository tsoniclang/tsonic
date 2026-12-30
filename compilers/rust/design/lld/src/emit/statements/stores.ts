/** [lld]
 * Owns: The replacement cut and the single installation into a prepared place.
 * Excludes: Duplicating installation on an ordinary continuation.
 */

import { design } from "../../../design.js";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import { type mut } from "@platform/core";
import { Prepared } from "../cleanup/entries.js";
import { type InstallValue } from "@program/targets/control/cleanup";
import type { Source } from "../frame/source.js";
import type { StatementKind, Store as WrittenStore, Update as WrittenUpdate } from "@core/bodies/statements";
import type { Grown } from "../../tree/expression.js";
import type { ExpressionId, Frame } from "../frame/frame.js";

/** [lld] Whether parts of the statement run on some paths only: a branch, a choice, a loop, a traversal or a protected body. */
export function divides(node: StatementKind<Use, Suspension, ItemDelivery>): boolean {
    design();
}

/** [lld] Read Outcomes.replacement at the replace event. Enter its local plan with the prepared operands, or write directly at installation when absent. An unchanged same-home transfer has no native write in either form. */
export function replace(
    frame: mut<Frame>,
    page: Source,
    node: WrittenStore<Use> | WrittenUpdate<Use>,
    place: ExpressionId,
    given: ExpressionId,
): void {
    design();
}

/** [lld] Append to the place instead of replacing it. The events of the replacement are consumed in the same order. Called by the
 * store for a Grown value. */
export function extendPlace(
    frame: mut<Frame>,
    page: Source,
    node: WrittenStore<Use>,
    place: ExpressionId,
    value: Grown,
): void {
    design();
}

/** [lld] Move the supplied source into the selected destination at work.at even on the residual failed-end path. A null source consumes the prepared value of the current operation. Consume this duty once even if the native source already occupies the destination. */
export function install(frame: mut<Frame>, page: Source, work: InstallValue, prepared: Prepared | null): void {
    design();
}
