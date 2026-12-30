import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Store, Update, Destructure } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";

/** [lld] Build one installation. Pass it to Outcomes.replacement when present, including on a failing old end. Otherwise install directly. Preserve source and destination once before selecting a group. Each arm uses its own replacement and installation rows. Record signalReplacement at the installation or its cleanup entry. Report a separate completed edge only if supplied. An unreachable replacement has no installation and no emitted signal. */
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

/** [lld] Use the checked place and saved coordinates. A direct local needs no second address. For repeated use of an evaluated projection keep one native ref before the old read and replacement. Never walk back through base expressions to infer stability. */
export function storePlace(frame: mut<Frame>, source: Source, use: Use, repeated: boolean): uint32 {
    design();
}

/** [lld] With the pattern source evaluated once, install its count, skipped elements, fields, staged defaults and rest. Preserve the order of selector evaluation and acquisition. Leave the statement completion to writeDestructure. */
export function bindParts(frame: mut<Frame>, source: Source, node: Destructure<Use>, base: uint32): void {
    design();
}
