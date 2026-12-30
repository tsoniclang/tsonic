/** [lld]
 * Owns: Which uses of a source place can meet a changing loan below an arm.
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
