/** [lld]
 * Owns: The Rust output under construction and its immutable module inputs.
 * Excludes: Borrowing the proof or advancing the selection.
 */

import { design } from "../../../design.js";
import type { borrow, mut } from "@platform/core";
import type { Program, SourceSite } from "@program/rows/program";
import type { Tree } from "../../tree/tree.js";
import type { Layout } from "../../layout/layout.js";

/** [lld] One output module. The selection is borrowed through layout. */
export class Link {
    /** [lld] Only destination for native rows. */
    tree: mut<Tree, tree>;
    /** [lld] Published declarations, constants and types. */
    readonly program: borrow<Program, program>;
    /** [lld] Native shapes and Rust spellings in this selection. */
    readonly layout: borrow<Layout, layout>;
    constructor(tree: mut<Tree>, program: Program, layout: Layout) {
        design();
    }
}

/** [lld] Preserve the site of the actual check, conversion or end in the native error. */
export function placeText(program: Program, site: SourceSite): string {
    design();
}
