/** [lld]
 * Owns: The use lines and the order of the items.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { mut } from "@platform/core";
import type { List } from "@platform/list";
import type { NativeAlias, Struct, Trait, SliceView } from "../tree/item.js";
import { RustFile } from "./files.js";
import type { Tree } from "../tree/tree.js";

/** [lld] Once usage is complete, print selected type definitions from the type tree in their source file. */
export function definitions(
    file: mut<RustFile>,
    tree: Tree,
    rows: List<Struct | NativeAlias | Trait | SliceView>,
    prefix: string,
): void {
    design();
}

export function requiresBoundary(tree: Tree): boolean {
    design();
}

/** [lld] Print the named synchronous producer, constructor, step and close from the typed routine. Print Option<Item> on an infallible step. Only a waiting producer has a future and offer gate. Do not derive the states, occupancy or borrowed storage from Rust syntax. */
/** [lld] Emit declarations and collect variant and static information at the declaration that owns it. */
export function printModule(tree: Tree, publicTypes: Tree | null, path: string, prefix: string, root: Tree): RustFile {
    design();
}

/** [lld] Print the promised implementations into a file apart from the structs. Every other file keeps the lint against unsafe code. */
export function printThreads(tree: Tree, path: string): RustFile | null {
    design();
}

export function unicodeModule(tree: Tree): boolean {
    design();
}
