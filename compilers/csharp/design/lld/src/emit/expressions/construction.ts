import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Initializer, AppendRange, FieldGroup } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { StatementRef } from "@core/bodies/structure";

/** [lld] Apply the supplied conversion and mark this field acquired only at install. Preserve unfinished struct storage. */
export function installField(
    frame: mut<Frame>,
    source: Source,
    item: Initializer<Use>,
    receiver: uint32,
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
    store: StatementRef | null,
): void {
    design();
}

/** [lld] Bind the spread source once. Install already observed fields in order at their selected positions. */
export function installGroup(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    receiver: uint32,
    value: uint32,
): void {
    design();
}
