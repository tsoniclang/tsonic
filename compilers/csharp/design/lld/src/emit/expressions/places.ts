import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Location, Use, BoundCheck } from "@program/targets/control/events";

/** [lld] Choose the original local or backing, then call projection once per component of the saved path. SelectOnly never reads the occupant. */
export function selectPlace(frame: mut<Frame>, source: Source, place: Location, root: uint32): uint32 {
    design();
}

/** [lld] Apply the selected copy, move or loan exactly at observe, without substituting writeback for a reference. */
export function observe(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Put a required observation or stable coordinate into the named binding. No managed byref survives a pause. */
export function save(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Check the evaluated operands at the original fault site only for the selected policy. Preserve the unsigned boundary and inclusion rule. */
export function checkBound(
    frame: mut<Frame>,
    source: Source,
    check: BoundCheck,
    index: uint32,
    length: uint32,
): void {
    design();
}

/** [lld] Read the root and every supplied component, preserving its native type and ref identity. */
export function location(frame: mut<Frame>, source: Source, place: Location): uint32 {
    design();
}
