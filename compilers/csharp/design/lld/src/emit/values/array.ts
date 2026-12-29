import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Construct, Fill } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Select a fixed array, list or managed storage from the admitted layout. Preserve independent rows on zero fill. */
export function array(frame: mut<Frame>, source: Source, node: Construct<Use> | Fill, values: uint32[]): uint32 {
    design();
}

/** [lld] Enumerate the live range of the selected home without copying its elements. */
export function enumerate(frame: mut<Frame>, collection: uint32): uint32 {
    design();
}

/** [lld] Read the selected count once, in source units. */
export function extentOf(frame: mut<Frame>, collection: uint32): uint32 {
    design();
}

/** [lld] Index a native home or consume a slot from the runtime block. */
export function elementOf(frame: mut<Frame>, collection: uint32, index: uint32, take: boolean): uint32 {
    design();
}
