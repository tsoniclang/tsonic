/** [lld]
 * Owns: Native consumption at a selected end, and duty flag updates.
 * Excludes: Inferring an end from native reachability.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { End } from "@program/targets/control/cleanup";
import type { Change } from "@program/targets/control/events";
import type { List } from "@platform/list";
import type { SourceSite } from "@program/rows/program";

/** [lld] End a value at its supplied location, a removed interval from high to low after shortening, an unclaimed offer or explicit physical storage. Keep the original site. */
export function writeEnd(reading: Reading, frame: mut<Frame>, end: End, site: SourceSite): void {
    design();
}

/** [lld] Sample each unless guard before the corresponding writes, then execute just the enabled writes in order. Never resample an entry condition after a write. */
export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    design();
}
