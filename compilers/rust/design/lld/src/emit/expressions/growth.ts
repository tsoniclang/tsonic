/** [lld]
 * Owns: The form in which a granted list extends the place of its store.
 * Excludes: The permission itself, which Event.giveTo carries.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { IdList } from "@base/identity/list";
import type { AppendRange, Construct } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Use } from "@program/targets/control/events";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] The list is copied. */
export const growsNot: uint32 = 0;
/** [lld] The list is the value of the store. The calls stand in place of the store. */
export const growsPlace: uint32 = 1;
/** [lld] The list takes the old content out of the place. The store puts it back. */
export const growsArm: uint32 = 2;

/** [lld] The form for this list. It is growsNot unless Event.giveTo of the leading spread names the store in Frame.growing. Called by
 * the list literal. */
export function growsAt(frame: Frame, page: Source, id: ExpressionRef, node: Construct<Use>): uint32 {
    design();
}

/** [lld] The value of the leading spread. If it lends an arm of a union, that arm becomes the place that grows. */
export function growFrom(frame: mut<Frame>, value: ExpressionId): void {
    design();
}

/** [lld] Whether the last range can be read where the place already changes. False if its place or a backing in Use.support can overlap
 * the place of the store. Called by the list literal, which then copies the range first. */
export function rangeStands(frame: Frame, page: Source, range: AppendRange<Use>): boolean {
    design();
}

/** [lld] Write or collect the calls that append the saved items and then the last range or list. Gives a Grown value for growsPlace,
 * the taken list for growsArm. Called after the completion of the list. */
export function growPlace(
    frame: mut<Frame>,
    way: uint32,
    items: IdList<Expression>,
    values: ExpressionId | null,
    spread: string,
): ExpressionId {
    design();
}

/** [lld] The runtime function that appends an owned list. */
export const spreadList = "tsonic_runtime::list::spread_list";

/** [lld] The runtime function that appends this range: a loan, an owned array or an owned list. */
export function rangeCall(page: Source, range: AppendRange<Use>): string {
    design();
}
