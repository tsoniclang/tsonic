import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Construct } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Select a fixed array, list or managed storage from the admitted layout. Carry the native extent only for sequence storage. Keep the selected receiver binding for an open factory, including dense list collections. Keep spread and view operations in their original order. Record positions stay field indices. */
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

/** [lld] Request an unsigned conversion only for an index whose emitted type is not already uint. Use the same choice for runtime element access, a retained coordinate and its bounds check. */
export function indexCast(frame: Frame, index: uint32): string {
    design();
}

/** [lld] Index a native home with its actual selector type, omitting an identity unsigned conversion, or consume a slot from the runtime block. Mark an indexed projection only for an array, span or ref-returning element. The CLR List indexer and TakeAt yield values. */
export function elementOf(frame: mut<Frame>, source: Source, collection: uint32, use: ElementUse): uint32 {
    design();
}

export class ElementUse implements ImplicitlyCopyable {
    readonly index: uint32;
    readonly element: TypeId;
    readonly take: boolean;
    readonly writable: boolean;

    constructor(index: uint32, element: TypeId, take: boolean, writable: boolean) {
        design();
    }
}

/** [lld] Allocate the selected receiver before the first incremental install. Keep the binding on the empty list aggregate so that generic selection can open the factory. Start lists empty and allocate the closed extent of fixed arrays. For an indirect nominal use Allocate with the closed payload type. The resulting Owner is created once before any fields are written. */
/** [lld] Emit the native element key of an incremental array and the receiver of a block factory as type uses. Keep imported element aliases visible in both the array declaration and its allocation. */
export function beginAggregate(frame: mut<Frame>, source: Source, node: Construct<Use>): uint32 {
    design();
}

/** [lld] Obtain the stored view of an evaluated array, slice or list block at the current observation. */
export function sliceOf(frame: mut<Frame>, collection: uint32): uint32 {
    design();
}
