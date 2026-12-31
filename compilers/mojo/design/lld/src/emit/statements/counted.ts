/** [lld] The original loop owns its induction variable. Require a fixed bound, no capture or address of the counter, one write and no continue or suspension. Read the actual typed initializer, strict comparison and sole unit step. Keep all body and cleanup statements. A failed proof restores the original declaration and while. */
import { design } from "../../../design.js";
import type { Loop } from "@core/bodies/statements";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { Block } from "../../tree/block.js";
import type { Variable } from "../../tree/statement.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

export function counted(
    reading: Reading,
    frame: mut<Frame>,
    node: Loop<Use>,
    initial: Variable,
    test: ExpressionId,
    body: Block,
): boolean {
    design();
}
