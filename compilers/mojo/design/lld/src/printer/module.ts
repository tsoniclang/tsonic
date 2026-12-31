/** [lld] Declare names fixed by selection before local helpers, then bind imports to the remaining names. Multiple overloads share a declaration. */
import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";

/** [lld] Emit non-import items once after binding names. Intern module paths in order of first use. Store the source and local spelling of each requested name in its group, including only referenced prelude aliases. Write one import per group. Wrap long groups with parentheses. Prepend these declarations to the body without inspecting rendered text. */
export function printModule(tree: Tree): string {
    design();
}
