/** [lld] Include associated types before required operations in a native trait. */
/** [lld] Bind and print native traits at module scope with their own method scope. */
/** [lld] Pass the routine variables without any struct origins. */
/** [lld] Open and close a separate name scope for each generic declaration. */
/** [lld] Bind the definitions of the module and the imports named by shared first. Then assign the remaining helper and import names, consulting the same collision table. Multiple overloads share a declaration. */
import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";

/** [lld] Emit non-import items once after binding names. Intern module paths in order of first use. Store the source and local spelling of each requested name in its group, including only referenced prelude aliases. Write one import per group. Separate adjacent routines and types by one empty line, with no leading empty line. Wrap long groups with parentheses. Prepend these declarations to the body without inspecting rendered text. */
export function printModule(tree: Tree): string {
    design();
}
