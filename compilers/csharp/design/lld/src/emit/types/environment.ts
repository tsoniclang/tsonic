import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Forward } from "@program/targets/control/bodies";

/** [lld] Use the ordered captures and separately selected body. Bind an ordinary local function, constrained struct or shared managed environment as required by storage and escape. */
export function environment(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    captures: uint32[],
    forward: Forward | null,
): uint32 {
    design();
}
