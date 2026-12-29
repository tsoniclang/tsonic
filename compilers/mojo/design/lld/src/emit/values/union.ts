/** [lld]
 * Owns: Native tags and selected conversions.
 * Excludes: Inferring membership by testing source names.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Cast, TypeTest } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Check the actual tag against the supplied alternatives. */
export function test(reading: Reading, frame: mut<Frame>, node: TypeTest<Use>, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Repackage a selected alternative with the originating loan or transferred ownership. */
export function widen(
    reading: Reading,
    frame: mut<Frame>,
    node: Cast<Use>,
    value: ExpressionId,
    result: TypeId,
): ExpressionId {
    design();
}
