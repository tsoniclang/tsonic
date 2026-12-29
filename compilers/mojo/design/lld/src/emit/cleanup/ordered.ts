/** [lld]
 * Owns: One native sequence of ends with entry points into its suffixes.
 * Excludes: Classifying a plan or comparing failure paths.
 */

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
