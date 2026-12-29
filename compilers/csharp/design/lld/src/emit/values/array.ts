import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Construct, Fill } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Select a fixed array, list or managed storage from the admitted layout. Preserve independent rows on zero fill. */
export function array(frame: mut<Frame>, source: Source, node: Construct<Use> | Fill, values: uint32[]): uint32 {
    design();
}
