import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Location } from "@program/targets/control/events";

/** [lld] Write the selected member, arm or saved index into an addressable native expression. Preserve original managed backing. */
export function projection(frame: mut<Frame>, source: Source, place: Location, root: uint32): uint32 {
    design();
}
