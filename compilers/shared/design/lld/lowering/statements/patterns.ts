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
 * Record each acquired binding before later parts and complete only after
 * the last successful part. Preserve partial ownership on failure.
 */
export function unpack(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Unpacking | UnpackingList): void {
    design();
}

/** [lld] Associate the required check with its original acquisition point. */
export function expect(frame: mut<Frame>, node: NodeId, action: Expecting): void {
    design();
}
