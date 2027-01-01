import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Store, Update, Destructure } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";

/** [lld] Use an already saved replacement without another temporary, otherwise stage before the first cleanup or dispatch. Build one installation. Pass it to Outcomes.replacement when present, including on a failing old end. Otherwise install directly. Preserve source and destination once before selecting a group. Each arm uses its own replacement and installation rows. Record signalReplacement at the installation or its cleanup entry. Report a separate completed edge only if supplied. An unreachable replacement has no installation and no emitted signal. A straight replacement that ends one platform owner without a hook and then installs the new owner in that same place may use Place.Exchange on the evaluated location. Complete the installation and end the displaced owner. A throwing Dispose then unwinds with the new owner installed. Keep guards, hooks and explicit failure paths on the supplied cleanup plan. */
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
/** [lld] A literal home is the singleton absence. Preserve the effects of a replacement and complete the event, with no physical store. */
export function install(frame: mut<Frame>, source: Source, at: Point, location: uint32, value: uint32): uint32 {
    design();
}

/** [lld] Read a proven present arm from the captured nullable location only when the checked store operates on the narrowed payload. An ordinary store reads its location directly. */
export function oldValue(frame: mut<Frame>, source: Source, place: Use, target: uint32): uint32 {
    design();
}

/** [lld] Respect the checked save and evaluate the place once. A narrowed native nullable payload has no separately assignable location. Preserve the entire nullable location through an update, projecting only the old read. A direct native variable or a chain of plain native struct fields on an ordinary local denotes a fixed location. Use that location directly for both reads and writes. This is a test of the emitted C# address form only. Keep one ref before the old read for a repeated element, call, indirection, or field through a loan. Never remove an authored ref or a selected save. */
export function storePlace(frame: mut<Frame>, source: Source, use: Use, repeated: boolean): uint32 {
    design();
}

/** [lld] Give each generated ordinal its own unsigned type. Compare the selected index against the normalized count. With the pattern source evaluated once, install its count, skipped elements, fields, staged defaults and rest. Preserve the order of selector evaluation and acquisition. Leave the statement completion to writeDestructure. */
export function bindParts(frame: mut<Frame>, source: Source, node: Destructure<Use>, base: uint32): void {
    design();
}

/** [lld] Check that a store supplies the precise owned binding saved by the selected right operand. Require a direct private local and identical emitted type. A previous value saved by Update never qualifies. */
function savedReplacement(frame: Frame, source: Source, node: Store<Use> | Update<Use>, value: uint32): boolean {
    design();
}
