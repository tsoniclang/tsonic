/** [lld]
 * An empty literal has no payload and needs no backing save when neither its address nor its lifetime escapes. Preserve all conversion events.
 * Consult the final family storage proof when eliminating a saved operand. A stored loan in any application rules out the substitution.
 * Owns: Which uses of a source place can meet a changing loan below an arm, and which saved numbers need no name.
 * An immediate loan of an immutable ordinary local may form its shared address at the use. Keep a home for captured or changing places, snapshots and loans that cross a suspension.
 * Excludes: The loans themselves, which emit/frame/arms.ts owns.
 */

import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Tell the frame about a use once its place is selected and before its address is formed. A selection without a store reads
 * nothing and is left out. Called for each finished use by expressions/expression. */
export function reachPlace(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): void {
    design();
}

/** [lld] A plain immediate shared reference already held by an immutable binding needs no second native name. Exclude changing homes, snapshots and conversions. */
export function sharedInput(frame: Frame, page: Source, use: Use, value: ExpressionId): boolean {
    design();
}

/** [lld] Whether a saved value needs no name of its own: a scalar literal including absence, an unchanging bitwise local, an existing shared reference, a grown value, or the loan of a complete list
 * that would otherwise move into the future of an async body together with its owner. Called for each finished use by
 * expressions/expression. */
export function inPlace(frame: Frame, page: Source, use: Use, temporary: BindingRef, value: ExpressionId): boolean {
    design();
}

/** [lld] Only a direct private numeric local, with no alias or capture, can be read after the right operand instead of using a saved copy. */
export function stableUpdate(page: Source, use: Use): boolean {
    design();
}
