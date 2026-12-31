import type { Source } from "../frame/source.js";
import type { TypeId } from "@types/rows/type-rows";
/** [lld] Keep strings immutable through preparation and concatenate at the selected use. */
import { design } from "../../../design.js";
import type { List } from "@platform/list";
import type { mut } from "@platform/core";
import type { Stored } from "../frame/address.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Join formatted parts by native addition in evaluation order. The first addition is string addition if either of its operands is already text, including a converted character or float. A single string needs no addition. Start with an empty string in every other case. */
export function joined(frame: mut<Frame>, parts: List<Stored>, startsAsText: boolean): ExpressionId {
    design();
}

/** [lld] Format a character or floating point part in its selected domain before joining. */
export function formatted(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}
