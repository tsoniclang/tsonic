/** [lld] Represent the location and rights already selected for an operand. A native address holds an evaluated base and key. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Location, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Address, Stored } from "../values/place.js";

/** [lld] Use placeAddress with the prepared base and keys. Keep the selected location through any conditional test without loading for SelectOnly. */
export function selectPlace(frame: mut<Frame>, source: Source, place: Location): Address {
    design();
}

/** [lld] Apply the access at observe. Copy the required parts, keep backing for Lend, transfer only at handoff for MoveValue and omit the load for SelectOnly. */
/** [lld] A borrowed callee needs the callable value itself. Exclusive invocation does not replace its storage. An ordinary argument still follows the formal passing convention. */
export function observe(frame: mut<Frame>, source: Source, use: Use, value: Stored, passLocation: boolean): Stored {
    design();
}

/** [lld] At a non-null Use.save call declare for the supplied home once, preserving a cell or a key where requested. Return a value read for owned storage, the original base and key for an address. Read a saved value directly from its base unless it occupies a cell. Only a saved location reads a declared key. */
export function save(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    design();
}
