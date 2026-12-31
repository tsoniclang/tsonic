/** [lld]
 * Owns: Rust directory declarations for the modules selected in one crate.
 * Excludes: Identifier allocation and physical file naming.
 */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Writer } from "../writer.js";

/** [lld] Group selected module rows by their planned scope. Emit each enclosing directory once. A direct child of the root is private. Nested members have crate visibility so sibling modules can refer to them. Resolve a physical file relative to its actual enclosing directory. */
export function directories(out: mut<Writer>, tree: Tree): void {
    design();
}
