import type { Source } from "../frame/source.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Forward } from "@program/targets/control/bodies";
import type { Suggestion } from "@program/targets/selection/suggestions";
import type { Frame } from "../frame/frame.js";
import { design } from "../../../design.js";

/** [lld] Reuse a bare slot or materialize the supplied capture value once, including any projection, transfer or descriptor. Name the new home from the captured operand. */
export function captureHome(frame: mut<Frame>, value: uint32, names: Suggestion): uint32 {
    design();
}

/** [lld] Select the callable method from the supplied forward, closure, instance or external key without inspecting its capture values. */
export function environmentMethod(source: Source, node: FunctionValue<Use>, forward: Forward | null): uint32 {
    design();
}
