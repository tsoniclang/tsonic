import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { End } from "@program/targets/control/cleanup";
import type { Change, Guard } from "@program/targets/control/events";
import type { List } from "@platform/list";

/** [lld] End the held value, descending detached range, outstanding offer or physical storage at its own site with its selected executor. */
export function writeEnd(frame: mut<Frame>, source: Source, end: End): void {
    design();
}

/** [lld] Apply each selected guard change once under its unless condition, using the required pre-change sample. */
export function applyChanges(frame: mut<Frame>, source: Source, changes: List<Change>): void {
    design();
}

/** [lld] Native flag for a guard or its entry snapshot. */
export function flag(frame: mut<Frame>, guard: Guard, snapshot: boolean): uint32 {
    design();
}
