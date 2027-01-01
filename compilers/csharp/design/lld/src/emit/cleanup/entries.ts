import type { SelectedBody } from "@program/targets/control/bodies";
import type { Homes } from "../frame/bindings.js";
import type { Cleanup, Region, StepRef, Action, Entry, Ordered, NativeGroup } from "@program/targets/control/cleanup";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Departure, EntryKey, Event } from "@program/targets/control/events";
import { ContentCall } from "./general.js";
import type { Point } from "@core/bodies/structure";

/** [lld] Call body.cleanup once with the exact retained homes. Keep visible ends even when no native storage needs release. */
export function projectCleanup(body: SelectedBody, homes: Homes): Cleanup {
    design();
}

/** [lld] Enter at Cleanup.first(key), stop at Arrive and follow Entry.success directly. At each retained entry, sample its guards, apply the selected entry changes once and choose NoWork, OrderedStart or StepRef. Preserve local installations. */
/** [lld] Skip a step chain only when protectedStep proves its exact plan is covered by the active physical interval. Preserve explicit prefixes in ordered scopes. */
export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: uint32 | ContentCall | null,
): void {
    design();
}

/** [lld] Reserve bool homes from the projection before any unopened close or ordinary use. */
export function reserveGuards(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Declare each guard with the supplied InitialFlag.value at fresh region entry. InitialFlag.initialRead false permits omission in a language with matching flow rules. C# verifies a finally block from the assignments before the try, even when every language path to the read writes the guard inside that try. Keep the initialization for definite assignment. Resumption never repeats it. */
export function declareGuards(frame: mut<Frame>, region: Region): void {
    design();
}

/** [lld] Place only guards whose Region.enter is null at fresh routine entry. A named enter belongs to its sequence, including each new loop iteration. Reserve conditional homes, including protected return payloads, once with their typed defaults in the routine before any guarded branch. Only C# storage is reserved here. Construct the owner and any backing cell in its original arm, and keep each occupancy update there. */
/** [lld] Finish native guard selection after writing the body. Keep conditional declarations that have a native binding or actual use, and drop only unread internal guard initializers and changes. */
export function freshGuards(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Report whether any reachable row has a completed path so its operand can be evaluated before the completion. This query never chooses a row. */
export function completedAt(source: Source, at: Point): boolean {
    design();
}

/** [lld] Consume a normal projected path once at its named completion. For a list of rows, pass each group’s completed departure to enterCleanup even when Cleanup.first is Arrive. A selector may need to reach the next finalizer. */
export function completeAt(frame: mut<Frame>, source: Source, at: Point): void {
    design();
}

/** [lld] Write the failed path of each native group once. A call catches and rethrows only when there is local failure work or a selector to carry. A bounds check emits its own fault after this work. */
export function failAt(frame: mut<Frame>, source: Source, event: Event): void {
    design();
}

/** [lld]
 * Write the supplied steps from start up to stop as nested ifs. Follow the exact guard, action, residual failure and installation edges.
 * Both arms of a guard end at its join, which follows after the if, so each reachable step is written once and nothing jumps.
 */
export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    start: StepRef | null,
    installation: uint32 | ContentCall | null,
    stop: StepRef | null,
): void {
    design();
}

/** [lld] Emit the supplied action and its residual failure work. When the action emitted no statement it cannot enter its failure handler. Install the prepared operand once, including a null InstallValue.source for a just-computed value. A missing prepared operand in that case is an invalid writer state. For EndRange with a ContentCall emit the native operation here, without replaying the range. Do not forward the operation to the failure continuation. Only a handler with native work needs catch. */
function action(frame: mut<Frame>, source: Source, row: Action, installation: uint32 | ContentCall | null): void {
    design();
}

/** [lld] Use the specified suffix index. Protect a nonempty suffix only. An empty suffix cannot enter its handler. Emit compatible using or one finalizer, nesting only for fallible ends with remaining work. Keep the last escaping failure. */
export function writeOrdered(frame: mut<Frame>, source: Source, entry: Entry, region: Ordered, limit: uint32): void {
    design();
}

/** [lld] A saved value may be installed at the very point that hands it off. Follow the selected replacement first, including samples and the changes at Install. The caller handles this same point's completion once after the installation. Separately supplied replacements keep their own installation completion. */
function savedInstallation(frame: mut<Frame>, source: Source, event: Event, row: uint32 | NativeGroup): void {
    design();
}

/** [lld] Within one native block combine adjacent protected calls that have the same residual according to shared. Only an uninitialized direct result declaration may intervene. Keep result storage outside the interval and retain the first handler and call order. Stop on any possible owner or handler change, branch or source note. */
/** [lld] Stop before a loop step, preserving its incoming continues. Rebase its block position by the number of nodes retained before it, including a step at the end. */
export function combineFailures(frame: mut<Frame>, source: Source): void {
    design();
}
