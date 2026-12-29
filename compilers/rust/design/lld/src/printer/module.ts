/** [lld]
 * Owns: The use lines and the order of the items.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import type { RustFile } from "../project/files.js";
import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";

export function requiresBoundary(tree: Tree): boolean {
    design();
}

/** [lld] Emit declarations and collect variant and static information at the declaration that owns it. */
export function printModule(tree: Tree, publicTypes: Tree | null, path: string, prefix: string, root: Tree): RustFile {
    design();
}

export function unicodeModule(tree: Tree): boolean {
    design();
}
