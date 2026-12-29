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

export function unpack(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Unpacking | UnpackingList): void {
    design();
}

export function expect(frame: mut<Frame>, node: NodeId, action: Expecting): void {
    design();
}
