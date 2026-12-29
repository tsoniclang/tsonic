import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast, TypeTest } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";
import type { Use } from "@program/targets/control/events";

/** [lld] Use the closed tag, null test or proven discriminant without boxing. */
export function test(frame: mut<Frame>, source: Source, node: TypeTest<Use>, value: uint32): uint32 {
    design();
}

/** [lld] Construct only the chosen arm and preserve the selected backing and payload. */
export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32, target: TypeId): uint32 {
    design();
}

/** [lld] Deliver an already checked alternative into its destination representation, including byte absence, tagged storage and exact identity. */
export function deliverValue(frame: mut<Frame>, source: Source, from: TypeId, to: TypeId, value: uint32): uint32 {
    design();
}

/** [lld] Read the selected nonempty payload once and keep the fallback conditional. With expression-only alternatives emit ?: directly. Only alternatives with statement prefixes need a result home and separate assignments. */
export function coalesce(frame: mut<Frame>, source: Source, left: Use, fallback: Use, result: TypeId): uint32 {
    design();
}

/** [lld] Deliver the selected arm to a typed read descriptor, preserving a supplied backing or forwarding a descriptor. */
export function unionRead(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Print the supplied source or narrowed set of tags directly for one transition between two tagged representations. */
function deliverArms(frame: mut<Frame>, source: Source, selected: TypeId, target: TypeId, value: uint32): uint32 {
    design();
}

/** [lld] Select the live left payload or the lazily evaluated fallback as one CLR location. Keep the fallback prefix conditional. */
function coalescePlace(frame: mut<Frame>, source: Source, left: Use, fallback: Use, result: TypeId): uint32 {
    design();
}
