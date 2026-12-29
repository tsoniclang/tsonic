import type { Source } from "../frame/source.js";
import type { TypeId } from "@types/rows/type-rows";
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

/** [lld] Format a character or floating point part in its selected domain before joining. */
export function formatted(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}
