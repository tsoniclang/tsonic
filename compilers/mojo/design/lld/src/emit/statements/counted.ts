/** [lld] The native iterable of a loop that shared has proved to count, for every integer type. Take the start from the written initializer and the end from the written test. Leave out a start of zero, except before a literal end. Null when the initializer or the test needs statements of its own or the counter is not a local. Then the declaration and the while stay. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Block } from "../../tree/block.js";
import type { Assign, Variable } from "../../tree/statement.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function counted(frame: mut<Frame>, initial: Variable, test: ExpressionId): ExpressionId | null {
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

/** [lld] Give the last emitted native loop a leading source label when present. */
export function loopLabel(frame: mut<Frame>, label: string | null): void {
    design();
}
