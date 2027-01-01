import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Store, Update, Destructure } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { Point, StatementRef } from "@core/bodies/structure";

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
/** [lld] When the value is a plain native operation whose left operand reads this same destination, assign with the operator: `x = x + n` is written as `x += n`. */
/** [lld] A literal home is the singleton absence. Preserve the effects of a replacement and complete the event, with no physical store. */
export function install(frame: mut<Frame>, source: Source, at: Point, location: uint32, value: uint32): uint32 {
    design();
}

/** [lld] Read a proven present arm from the captured nullable location only when the checked store operates on the narrowed payload. An ordinary store reads its location directly. */
export function oldValue(frame: mut<Frame>, source: Source, place: Use, target: uint32): uint32 {
    design();
}

/** [lld] Write the destination. A narrowed native nullable payload has no separately assignable location. Return the entire nullable location, and project only the old read. */
export function storePlace(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}

/** [lld] Whether nothing else happens at this event: one group of ways out, no failure, a replacement that only installs, and a completed path whose entry has no work, test or flag change and arrives at once. */
export function uneventful(source: Source, at: Point): boolean {
    design();
}

/** [lld] Whether a checked call reaches the place, itself or below struct fields. A store writes it at once if its value emits nothing and the replacement is uneventful. Otherwise keep one ref before the value. */
export function readsElement(frame: Frame, target: uint32): boolean {
    design();
}

/** [lld] Make the written destination usable for a read and a later store. Respect the checked save. A direct native variable, or a chain of plain native struct fields on an ordinary local, on `this` or on a ref local that is never rebound denotes a fixed location. Use that location directly. This is a test of the emitted C# address form only. Otherwise keep one ref before the old read. Never remove an authored ref or a selected save. */
export function keptPlace(frame: mut<Frame>, source: Source, use: Use, target: uint32): uint32 {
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

/** [lld] Observe old before right. Compute in the selected width and retain the old occupant until replacement. When the right observation cannot be reached, emit its stopping operation and omit the computation, replacement and installation. Protect the arithmetic at Update.compute, keep its result through the normal completion and only then evaluate the replacement transfer. Use the same prepared place for old and install. A field on a native value local needs no ref temporary. A required snapshot of the old value remains independent of the place. Use left operand evaluation for an ordinary local numeric snapshot only if nothing is emitted before the right operand and the snapshot is private to the update. If nothing is emitted for the right operand, no old value is saved, the operation is a plain native operator without wrapping, and neither the computation nor the installation has another way out, write the place once as `place += value`. This needs no ref for an element, a call or a field through a loan. */
export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    design();
}
