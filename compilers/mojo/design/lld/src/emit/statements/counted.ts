/** [lld] Return the native iterable only after checking the last statement of the supplied block against the shared proof. Separately recognize a solitary local increment or decrement that may be written on each back edge. Never move it through a finalizer. */
/** [lld] Use only a shared counted-loop proof. Check the native representation of its initializer, test and advance without repeating the proof. Read the actual typed initializer, strict comparison and sole unit step. Use the single-argument range for zero when the bound supplies the checked type. Keep all body and cleanup statements. A failed proof restores the original declaration and while. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Block } from "../../tree/block.js";
import type { Assign, Variable } from "../../tree/statement.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function counted(frame: mut<Frame>, initial: Variable, test: ExpressionId, body: Block): ExpressionId | null {
    design();
}

/** [lld] The complete back edge must reduce to one local scalar increment or decrement, with no intervening cleanup. */
export function localAdvance(frame: Frame, next: Block): Assign | null {
    design();
}

/** [lld] A range consumes its counter declaration. Otherwise re-emit the initializer before the native while. */
export function writeCounter(
    frame: mut<Frame>,
    initial: Variable | null,
    test: ExpressionId | null,
    range: ExpressionId | null,
    body: Block,
): void {
    design();
}
