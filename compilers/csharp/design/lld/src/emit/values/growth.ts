import { design } from "../../../design.js";
import type { AppendRange, Construct, Interpolate } from "@core/bodies/expressions";
import type { ExpressionRef, StatementRef } from "@core/bodies/structure";
import type { Store } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import type { Frame, Growing } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Describe the store that is written now. Take the saved old text only when shared grants its acquisition to this store, and plain only when no group of the replacement ends a value. */
export function growing(source: Source, id: StatementRef, node: Store<Use>): Growing {
    design();
}

/** [lld] The first part of this text may be extended: its own acquisition has the grant, or it reads the old value of the compound store. */
export function growsText(frame: Frame, source: Source, node: Interpolate<Use>): boolean {
    design();
}

/** [lld] Copy the range of the first part, join the prepared rest once and extend the copy with Text.Extend. The old value stays until the store replaces it. */
export function growText(frame: mut<Frame>, source: Source, node: Interpolate<Use>, values: uint32[]): uint32 {
    design();
}

/** [lld] The leading spread is the whole old list of this store, has the grant and no element duty, and both are the same growing form. */
export function growsList(
    frame: Frame,
    source: Source,
    id: ExpressionRef,
    node: Construct<Use>,
    first: AppendRange<Use>,
): boolean {
    design();
}

/** [lld] Append the prepared items to the list in its place at the installation. Nothing can fail between the preparation and this step. */
export function growList(frame: mut<Frame>, place: uint32, items: uint32): void {
    design();
}
