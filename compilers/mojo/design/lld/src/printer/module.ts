/** [lld] Declare names fixed by selection before local helpers, then bind imports to the remaining names. Multiple overloads share a declaration. */
import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";

export function printModule(tree: Tree): string {
    design();
}
