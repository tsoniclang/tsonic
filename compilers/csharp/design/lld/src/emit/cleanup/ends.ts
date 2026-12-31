import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { End, EndRange } from "@program/targets/control/cleanup";
import type { ConstantId } from "@core/storage/constant";
import type { Location, MeasuredLength, Change, Guard } from "@program/targets/control/events";
import type { List } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] End the held value, descending detached range, outstanding offer or physical storage at its own site with its selected executor. A word and a lexical function with no environment have no physical storage end. A consuming hook uses the selected receiver ABI. A stored receiver receives the owning cell, with the last value transferred into a cell only when it has no such home. When a gate already closed a child, omit only the whole end or storage release of that claimed binding. For a yield omit its claimed EndOffer. Guard updates, projections, other ends and changes keep their order. A raw block releases its storage by Free after element ends. Its indexed End operation has a different contract. Apply this distinction to both whole value and storage release. */
export function writeEnd(frame: mut<Frame>, source: Source, end: End): void {
    design();
}

/** [lld] End the detached elements in descending order using the selected range bounds. The element policy is separate from the owning block. */
function endRange(frame: mut<Frame>, source: Source, end: EndRange): void {
    design();
}

/** [lld] The end of one stored owner. A function or an implementation whose release needs the caller executor runs as work of that executor, because what it holds reads the executor there. Every other owner has its own end operation. */
function endOwner(frame: mut<Frame>, source: Source, type: TypeId, value: uint32, release: string): uint32 {
    design();
}

/** [lld] Apply each selected guard change once under its unless condition, using the required pre-change sample. */
export function applyChanges(frame: mut<Frame>, source: Source, changes: List<Change>): void {
    design();
}

/** [lld] Native flag for a guard or its entry snapshot. */
/** [lld] Request the current guard or its sample for a read. Targets of literal changes name the reserved slot directly. */
export function flag(frame: mut<Frame>, guard: Guard, snapshot: boolean): uint32 {
    design();
}

/** [lld] Use the named measured result, a supplied location or a fixed endpoint for the detached range. */
function bound(frame: mut<Frame>, source: Source, input: Location | ConstantId | MeasuredLength): uint32 {
    design();
}
