/** [lld] Use only a shared counted-loop proof. Check the native representation of its initializer, test and advance without repeating the proof. Read the actual typed initializer, strict comparison and sole unit step. Use the single-argument range for zero when the bound supplies the checked type. Keep all body and cleanup statements. A failed proof restores the original declaration and while. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Block } from "../../tree/block.js";
import type { Variable } from "../../tree/statement.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function counted(frame: mut<Frame>, initial: Variable, test: ExpressionId, body: Block): boolean {
    design();
}
