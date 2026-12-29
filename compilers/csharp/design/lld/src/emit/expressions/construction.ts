import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Initializer, AppendRange, FieldGroup } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Apply the supplied conversion and mark this field acquired only at install. Preserve unfinished struct storage. Select the field through fieldOf for the native payload, including Owner.Data for an identity receiver. */
export function installField(
    frame: mut<Frame>,
    source: Source,
    item: Initializer<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
    design();
}

/** [lld] Use the active receiver and remaining count. Grow private storage only when giveTo identifies the current store. Preserve the original while preparing the suffix. */
export function appendRange(
    frame: mut<Frame>,
    source: Source,
    item: AppendRange<Use>,
    value: uint32,
    store: uint32,
): void {
    design();
}

/** [lld] Use the spread source in its saved home or bind it once if it is still an expression. Bind every FieldGroup.parts output in layout order, including overwritten fields with their own end. Use fields alone for installation order. Unpack each part once, including overwritten fields. A surviving use saved in one of those very parts observes that home once, with no repeated projection or declaration. Apply the selected observation and installation in order. An unpacked field supplies the projection from the part already read. Account for the native base and selection at that load. For an ordinary spread field use initialValue, including widening into an optional field. Deliver a projected field in the representation of its destination, including a non-null source entering an optional field. */
export function installGroup(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
    design();
}

/** [lld] Write the selected field or element into its declared native representation before installation. Preserve the actual location of a borrowed field. A field without a descriptor still needs ordinary value conversion when its concrete source and destination differ. */
export function initialValue(frame: mut<Frame>, source: Source, item: Initializer<Use>, receiver: BindingRef): uint32 {
    design();
}
