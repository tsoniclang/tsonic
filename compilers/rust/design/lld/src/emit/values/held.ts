/** [lld]
 * Owns: Uses of a source place and native storage inside a future or growing assignment.
 * An immediate loan of an immutable ordinary local may form its shared address at the use. Keep a home for captured or changing places, snapshots and loans that cross a suspension.
 * Excludes: The loans themselves, which emit/frame/arms.ts owns.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Tell the frame about a use once its place is selected and before its address is formed. A selection without a store reads
 * nothing and is left out. Called for each finished use by expressions/expression. */
export function reachPlace(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): void {
    design();
}

/** [lld] A growth plan belongs to its assignment. Build the view of a complete local list inside its future. */
export function atDestination(frame: Frame, value: ExpressionId): boolean {
    design();
}
