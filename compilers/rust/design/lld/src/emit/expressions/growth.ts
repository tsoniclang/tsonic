/** [lld]
 * Owns: The form in which a granted list or text extends the place of its store.
 * Keep the original binding word when changing an option projection into a write.
 * An unsaved read of a text literal in a mixed template uses the same text part as a plain join.
 * Excludes: The permission itself, which Event.giveTo carries.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { IdList } from "@base/identity/list";
import type { AppendRange, Construct, Interpolate } from "@core/bodies/expressions";
import type { Store } from "@core/bodies/statements";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Use } from "@program/targets/control/events";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Kind } from "@types/domains/domains";

/** [lld] The list or text is copied. */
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

/** [lld] The value of the leading spread or the first part of a text. If it reads an arm of a union, that arm becomes the place that grows. */
export function growFrom(frame: mut<Frame>, value: ExpressionId): void {
    design();
}

/** [lld] The form for the text of a compound store. Unless it is growsNot, the store saves no copy of the old text. Event.giveTo of
 * Store.previous.old gives the permission. Called by the store and by growsText. */
export function growsOld(frame: Frame, page: Source, node: Store<Use>): uint32 {
    design();
}

/** [lld] The form for this text. Event.giveTo at the observation of the first part, or growsOld if that part reads the saved old
 * text, gives the permission. Called by the interpolation. */
export function growsText(frame: Frame, page: Source, id: ExpressionRef, node: Interpolate<Use>): uint32 {
    design();
}

/** [lld] Write or collect the calls that append the saved items and then the last range or list. Gives a Grown value for growsPlace,
 * the taken list for growsArm. Called after the completion of the list. */
export function growList(
    frame: mut<Frame>,
    way: uint32,
    items: IdList<Expression>,
    values: ExpressionId | null,
    spread: string,
): ExpressionId {
    design();
}

/** [lld] Hold one evaluated part until all parts are ready: a loan for a text, a value that prints itself for the other types. The
 * reference already supplied for a text needs no extra address. The final part may lend its own place, since nothing is evaluated after it. Called by the interpolation in source order. */
export function textPart(frame: mut<Frame>, value: ExpressionId, text: boolean, final: boolean): ExpressionId {
    design();
}

/** [lld] Write or collect the calls that append the held parts of a text, in the forms of growList. Both a native reference and a freshly borrowed text take the text extension path. Use the source part kind to choose String::push for char, String::push_str for text and words::append for the remaining formatted operands. The prefix is not in the prepared suffix. */
export function growText(
    frame: mut<Frame>,
    page: Source,
    node: Interpolate<Use>,
    way: uint32,
    parts: IdList<Expression>,
): ExpressionId {
    design();
}

/** [lld] The runtime function that appends an owned list. */
export const spreadList = "tsonic_runtime::list::spread_list";

/** [lld] The runtime function that appends this range: a loan, an owned array or an owned list. */
export function rangeCall(page: Source, range: AppendRange<Use>): string {
    design();
}

/** [lld] The text of a floating number follows the language. Every other part prints itself. `lent` says that a join reads
 * the part, so a copy of it becomes its place. */
export function shownPart(frame: mut<Frame>, kind: Kind, value: ExpressionId, lent: boolean): ExpressionId {
    design();
}
