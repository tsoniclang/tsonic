import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Arm } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Block } from "../../tree/block.js";

/** [lld] Build the ordered comparisons of one arm. A key evaluates the remaining keys only on a miss. Complete reached keys inside out before Arm.decision when present. For a direct key defer its completion to the arm join. */
function matchKeys(frame: mut<Frame>, source: Source, arm: Arm<Use>): ExpressionId {
    design();
}

/** [lld] Take a matching arm once, otherwise execute the already built remaining search. Take Arm.decision on the matched flag if supplied. Test a guard only on a match. Complete a reached guard and then the enclosing decision on normal rejoining. A null hit shares the miss block. Complete its reached tests before that common body. */
export function comparison(
    frame: mut<Frame>,
    source: Source,
    arm: Arm<Use>,
    hit: Block | null,
    miss: Block | null,
): Block {
    design();
}
