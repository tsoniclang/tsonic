/** [lld]
 * Owns: One native sequence of ends with entry points into its suffixes.
 * Excludes: Classifying a plan or comparing failure paths.
 */

import type { Sequence } from "@core/bodies/statements";
import type { StatementRef, ScopeRef } from "@core/bodies/structure";
import type { Ordered, Entry, OrderedStart } from "@program/targets/control/cleanup";
import type { uint32, mut } from "@platform/core";
import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Enter at start.index. OrderedEnd.activeFrom is Enter for all exits from scope entry, Point for every exit after the selected acquisition succeeds, or null for no certified interval. Leave a delegated root to its native finalizers or suspended close. Use the published suffix on each actual exit including acquisition failure. Never infer it from the declaration or a site. Read the condition from the entry sample before any changes, using the live flag only for an unsampled condition. Skip false ends with their before changes. Clear active duties before consuming them. Keep the last escaping failure through all remaining ends and use entry.onFailure. Use orderedEnd for suffixes, activation close and lexical finalizers alike. A failure of an end that passes unchanged to the caller marks Frame.raises, so that a body that gives a task turns it into the failure of that task. */
export function writeOrdered(
    reading: Reading,
    frame: mut<Frame>,
    entry: Entry,
    start: OrderedStart,
    installation: Installation | null,
): void {
    design();
}

/** [lld] Select an ordered task root only when every duty is a whole guarded frame field, activeFrom is supplied, no flags or guarded changes intervene and no per-exit handler must transform the result. Keep every other entry at its selected point. */
export function terminalScope(reading: Reading, frame: Frame): ScopeRef | null {
    design();
}
/** [lld] Emit the common root ends in the supplied order. Test actual occupancy before each take. Use finally for every remaining suffix when an end can raise. Skip this scope in inline entries only while the driver owns it. */
export function writeTerminal(reading: Reading, frame: mut<Frame>, scope: ScopeRef): void {
    design();
}

/** [lld] Select a synchronous root with multiple exits only when every ordered end has an unconditional interval expressible as lexical nesting. Match starts at Enter or exact acquisition points in reverse end order. Reject guards, deferred changes, installations, success residuals with any work after walking through empty terminal keys or failure routing that requires other work. The projection alone proves continuity across replacement. A null interval always retains entry emission. Use the supplied ordered entries directly when multiple throwing intervals would nest native finally around an early return. Mojo 1.3 can abort in lowering this shape. Keep all selected release and replacement edges. Select this restriction at the final return child of a lexical sequence when both failing ends are already active. Without such a return, including a void fallthrough, keep lexical intervals. */
export function lexicalEnds(reading: Reading, frame: Frame, root: Sequence): uint32 {
    design();
}

/** [lld] Count consecutive certified intervals in reverse end order at this boundary. Null child means Enter. For a direct declaration compare the exact complete point, including its phase. No matching by binding, textual position or presence of a statement alone. */
function startsHere(reading: Reading, order: Ordered, remaining: uint32, child: StatementRef | null): uint32 {
    design();
}

/** [lld] Open native protections at entry or after the successful acquisition and return the number still to open. A failed acquisition remains outside its own finalizer. */
export function beginIntervals(
    reading: Reading,
    frame: mut<Frame>,
    scope: ScopeRef,
    remaining: uint32,
    child: StatementRef | null,
): uint32 {
    design();
}

/** [lld] Close innermost first with the published work and site in each finally. Raise through the next enclosing finalizer so its failure takes priority. Leave local installations and source finalizers at their selected points. Splice the body directly when the published release emits no native instructions. An empty finally can turn a nonthrowing suite into a Mojo 1.3 diagnostic. */
export function endIntervals(reading: Reading, frame: mut<Frame>, scope: ScopeRef): void {
    design();
}
