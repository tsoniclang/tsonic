import { design } from "../../../design.js";
import type { Construct } from "@core/bodies/expressions";
import type { ExpressionRef, StatementRef } from "@core/bodies/structure";
import type { Store } from "@core/bodies/statements";
import type { EntryKey, Use } from "@program/targets/control/events";
import type { Frame, Growing } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Record the selected list store and whether its replacement only installs a result. */
export function growing(source: Source, id: StatementRef, node: Store<Use>): Growing {
    design();
}

/** [lld] Whether the cleanup of a replacement consists of the installation alone: one step without a sample, a change, a further step or a failure. */
export function onlyInstalls(source: Source, replacement: EntryKey): boolean {
    design();
}

/** [lld] The leading spread is the whole old list of this store, has the grant and no element duty, and both are the same growing form. */
export function growsList(frame: Frame, source: Source, id: ExpressionRef, node: Construct<Use>): boolean {
    design();
}

/** [lld] Append the prepared items to the list in its place at the installation. Nothing can fail between the preparation and this step. */
export function growList(frame: mut<Frame>, place: uint32, items: uint32): void {
    design();
}
