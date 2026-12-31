/** [lld]
 * A module declaration does not authorize all deprecated references inside its body.
 * Owns: Rust directory declarations for the modules selected in one crate.
 * An approved sibling imports the crate declaration under its planned name.
 * Excludes: Identifier allocation and physical file naming.
 */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Module } from "../../tree/item.js";
import type { List } from "@platform/list";
import type { Writer } from "../writer.js";

/** [lld] Group selected module rows by their planned scope. Emit each enclosing directory once. Only a direct child of the crate root is private. Nested members have crate visibility so sibling modules can refer to them. Resolve a physical file relative to its actual enclosing directory. */
export function directories(out: mut<Writer>, files: List<Module>, root: boolean): void {
    design();
}
