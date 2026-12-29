/** [lld]
 * Owns: One native sequence of ends with entry points into its suffixes.
 * Excludes: Classifying a plan or comparing failure paths.
 */

import type { ScopeRef } from "@core/bodies/structure";
import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Entry, OrderedStart } from "@program/targets/control/cleanup";

/** [lld] Enter at start.index. The interval opened by OrderedEnd.activeFrom starts after the selected acquisition succeeds. Use the published suffix on each actual exit including acquisition failure. Never infer it from the declaration or a site. Skip false ends with their before changes. Clear active duties before consuming them. Keep the last escaping failure through all remaining ends and use entry.onFailure. */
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
