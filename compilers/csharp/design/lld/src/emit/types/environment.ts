import type { Source } from "../frame/source.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Forward } from "@program/targets/control/bodies";
import type { Suggestion } from "@program/targets/selection/suggestions";
import type { Frame } from "../frame/frame.js";
import { design } from "../../../design.js";

/** [lld] Reuse a bare slot or materialize the supplied capture value once, including any projection, transfer or descriptor. Name the new home from the captured operand. */
function captureHome(frame: mut<Frame>, value: uint32, names: Suggestion): uint32 {
    design();
}

/** [lld] Evaluate captures in order in the representation of the selected nested binding. Bind an ordinary local function, constrained struct or shared managed environment as required by storage and escape. Only a bare slot can pass by slot number. A projected, lent, tagged, taken or materialized reference needs the value of that expression in the capture, including its UnionLoan tag. Use captureHome for each evaluated capture. */
export function environment(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    forward: Forward | null,
): uint32 {
    design();
}
