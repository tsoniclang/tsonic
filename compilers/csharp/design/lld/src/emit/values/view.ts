import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Use the selected delivery with its closed receiver and dispatch, keeping ref access and the actual end. */
export function view(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    design();
}
