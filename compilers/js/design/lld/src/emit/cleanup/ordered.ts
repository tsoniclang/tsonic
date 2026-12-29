/** [lld] Share one native end suffix for each ordered region in its lexical environment. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Entry, Ordered, OrderedStart } from "@program/targets/control/cleanup";

/** [lld] Write the suffix from start.index. Honor sampled conditions and before changes. Use nested finalizers to run remaining ends on failure and follow onFailure only after the suffix. */
export function writeOrdered(
    frame: mut<Frame>,
    source: Source,
    entry: Entry,
    order: Ordered,
    start: OrderedStart,
): void {
    design();
}
