/** [lld]
 * Owns: lowering `Unpacking`, `UnpackingList` and `Expecting`
 * Excludes: typing defaults, computing releases
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type Expecting, Unpacking, type UnpackingList } from "../../typing/rows/statements.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Visit one source, ordered selectors, field positions, holes and rest.
 * UnpackingList transfers hidden parts atomically. Leave holes unbound.
 * Name the count and skipped storage from that same acquisition when present.
 * A rest part names the tail binding. Records have neither count nor skipped storage.
 * Keep later checks, defaults and declarations in source order. Failure
 * preserves the earlier acquisitions and skips all later work.
 */
export function unpack(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Unpacking | UnpackingList): void {
    design();
}

/** [lld] At this exact sequence position, attach the limit and emit Bound at PatternCheck.check. */
export function expect(frame: mut<Frame>, node: NodeId, action: Expecting): void {
    design();
}
