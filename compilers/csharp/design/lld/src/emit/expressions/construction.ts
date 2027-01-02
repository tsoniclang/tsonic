import { design } from "../../design.js";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Fill } from "@core/bodies/expressions";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Construct, Initializer, AppendRange, FieldGroup } from "@core/bodies/expressions";
import { type Use } from "@program/targets/control/events";
import type { BindingRef } from "@core/bodies/structure";

/** [lld] Apply the supplied conversion and mark this field acquired only at install. Preserve unfinished struct storage. Type the receiver from its home. For a record, select the field through fieldOf in the fieldStorage type of the destination, including Owner.Data for an identity receiver. Restore the enclosing expression type after assignment. */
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

/** [lld] Permit a single inline literal only for dense ordered initializers without saves when each reachable install is unchecked, has no replacement and has no work before arrival in any native group. */
export function jointLiteral(frame: Frame, source: Source, node: Construct<Use>): boolean {
    design();
}

/** [lld] If an operand needs preceding statements, materialize the row and install the already prepared values once before those statements. Keep the rest incremental. */
export function startLiteral(frame: mut<Frame>, source: Source, node: Construct<Use>, values: uint32[]): void {
    design();
}

/** [lld] Outside a joint literal keep an addressable or partially owned receiver, spreads, checks, unreachable installs and nontrivial completions incremental. */
export function needsReceiver(frame: Frame, source: Source, node: Construct<Use>): boolean {
    design();
}

/** [lld] Use the closed extent and zero. Allocate independent mutable rows without evaluating any synthetic operand. */
export function writeFill(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Fill): uint32 {
    design();
}

export function completeParts(frame: mut<Frame>, source: Source, node: Construct<Use>): void {
    design();
}
