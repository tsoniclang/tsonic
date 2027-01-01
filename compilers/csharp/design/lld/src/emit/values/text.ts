import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Interpolate } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Record the checked format of each part in source order. Strings pass through unchanged. */
export function joinText(frame: mut<Frame>, source: Source, node: Interpolate<Use>, values: uint32[]): uint32 {
    design();
}
