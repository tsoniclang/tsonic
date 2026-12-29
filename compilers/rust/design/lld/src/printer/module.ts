/** [lld]
 * Owns: The use lines and the order of the items.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";

export function requiresBoundary(tree: Tree): boolean {
    design();
}

export function printModule(tree: Tree, publicTypes: Tree | null): string {
    design();
}

export function unicodeModule(tree: Tree): boolean {
    design();
}
