import { design } from "../../../design.js";
import type { Type } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Construct } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Select a fixed array, list or managed storage from the admitted layout. Carry the native extent only for sequence storage. Record positions stay field indices. */
export function array(frame: mut<Frame>, source: Source, node: Construct<Use>, values: uint32[]): uint32 {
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
export function elementOf(
    frame: mut<Frame>,
    collection: uint32,
    index: uint32,
    take: boolean,
    writable: boolean,
): uint32 {
    design();
}

/** [lld] Allocate the selected receiver before the first incremental install. Start lists empty and allocate the closed extent of fixed arrays. For an indirect nominal use Allocate with the closed payload type. The resulting Owner is created once before any fields are written. */
export function beginAggregate(frame: mut<Frame>, source: Source, node: Construct<Use>): uint32 {
    design();
}

/** [lld] Obtain the stored view of an evaluated array, slice or list block at the current observation. */
export function sliceOf(frame: mut<Frame>, collection: uint32): uint32 {
    design();
}

/** [lld] One CLR span representation for read and write projections from fixed storage, stack-only parameters and local ranges. */
export function spanType(type: Type, mutable: boolean): Type {
    design();
}
