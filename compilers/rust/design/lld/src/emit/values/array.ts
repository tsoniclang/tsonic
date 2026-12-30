/** [lld]
 * Owns: Construction of fixed Rust arrays.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Fill } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] Place the acquired elements in their supplied order without cloning a prototype. */
export function array(frame: mut<Frame>, page: Source, type: TypeId, parts: IdList<Expression>): ExpressionId {
    design();
}

/** [lld] Construct the exact zero for each element of this fixed extent, including nested arrays. */
export function zeroArray(frame: mut<Frame>, page: Source, row: Fill, type: TypeId): ExpressionId {
    design();
}
