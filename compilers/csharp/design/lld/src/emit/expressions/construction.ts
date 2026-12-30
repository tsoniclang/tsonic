import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Initializer, AppendRange, FieldGroup } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { BindingRef } from "@core/bodies/structure";
import { design } from "../../../design.js";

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

/** [lld] Bind the spread once and declare any staged parts in their selected homes before individual field installations. */
export function stageGroup(frame: mut<Frame>, group: FieldGroup<Use>, value: uint32): void {
    design();
}

/** [lld] For an already staged part perform its selected observation and delivery. Return null if the expression writer must evaluate the initializer at this position. */
export function groupValue(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    item: Initializer<Use>,
    receiver: BindingRef,
): uint32 | null {
    design();
}
