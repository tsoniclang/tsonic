/** [lld]
 * Data and work: A function name with the types of its inputs as written, without blanks, for a selector in a
 *   statement about native code
 * Excludes: Which overload a call takes
 */

import { design } from "../../design.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export function compact(text: string): string {
    design();
}

export function written(syntax: Syntax, node: NodeId): string {
    design();
}
