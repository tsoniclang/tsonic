import type { Source } from "../frame/source.js";
import type { TypeId } from "@types/rows/type-rows";
/** [lld] Keep strings immutable through preparation and concatenate at the selected use. */
import { design } from "../../../design.js";
import type { List } from "@platform/list";
import type { mut } from "@platform/core";
import type { Stored } from "../frame/address.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Join formatted parts by native addition in evaluation order. Start with an empty string only if the first part is not a string or the list is empty. */
export function joined(frame: mut<Frame>, parts: List<Stored>, firstString: boolean): ExpressionId {
    design();
}

/** [lld] Format a character or floating point part in its selected domain before joining. */
export function formatted(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}
