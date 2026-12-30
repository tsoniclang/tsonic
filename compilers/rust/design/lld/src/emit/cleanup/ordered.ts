/** [lld]
 * Owns: One native sequence of ends with entry points into its suffixes.
 * Excludes: Classifying a plan or comparing failure paths.
 */

import type { CleanupInput } from "./entries.js";
import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Entry, Ordered, OrderedStart } from "@program/targets/control/cleanup";

/** [lld] Enter at start.index. Skip false ends with their before changes. Clear active duties before consuming them. Keep the last escaping failure through all remaining ends and use entry.onFailure. */
export function writeOrdered(frame: mut<Frame>, page: Source, entry: Entry, order: Ordered, input: CleanupInput): void {
    design();
}
