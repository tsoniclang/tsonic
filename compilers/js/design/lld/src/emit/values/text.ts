/** [lld] Keep strings immutable through preparation and concatenate at the selected use. */
import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Join already formatted text in evaluation order, using native concatenation or one array join for many parts. */
export function joined(frame: mut<Frame>, parts: IdList<Expression>): ExpressionId {
    design();
}
