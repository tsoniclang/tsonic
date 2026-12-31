import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Interpolate } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Join the evaluated parts from first on in order with the selected formatter and immutable text result. */
export function joinText(
    frame: mut<Frame>,
    source: Source,
    node: Interpolate<Use>,
    values: uint32[],
    first: uint32,
): uint32 {
    design();
}
