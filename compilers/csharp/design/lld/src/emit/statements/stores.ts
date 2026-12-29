import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Point } from "@core/bodies/structure";
import type { Use } from "@program/targets/control/events";
import type { Store, Update } from "@core/bodies/statements";

/** [lld] Build one installation. Pass it to Outcomes.replacement when present, including on a failing old end. Otherwise install directly. */
export function replace(
    frame: mut<Frame>,
    source: Source,
    node: Store<Use> | Update<Use>,
    location: uint32,
    value: uint32,
): void {
    design();
}

/** [lld] Return the native block writing the prepared value to the evaluated destination, preserving the installation event and occupancy changes. */
export function install(frame: mut<Frame>, source: Source, at: Point, location: uint32, value: uint32): uint32 {
    design();
}

/** [lld] Bind one address before an old-value read and installation when the selected operand would be evaluated twice. */
export function storePlace(frame: mut<Frame>, source: Source, use: Use, repeated: boolean): uint32 {
    design();
}
