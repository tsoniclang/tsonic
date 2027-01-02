import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function flatten(frame: mut<Frame>, source: Source, type: TypeId, value: uint32): uint32 {
    design();
}
