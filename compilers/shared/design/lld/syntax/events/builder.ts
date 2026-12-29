/** [lld]
 * Data and work: Commit complete items in preorder, intern spellings, record child offsets
 * Excludes: guessing a production from its children
 */

import { design } from "../../design.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import type { UnitSource } from "../../source/project.js";
import { type Completions } from "./events.js";
import { FileTree } from "./file-tree.js";

function appendItem(
    tree: mut<FileTree>,
    item: Completions,
    pending: mut<Uint32Vector>,
    reports: mut<Reports>,
): boolean {
    design();
}

export class SyntaxBuilder {
    constructor() {
        design();
    }

    appendItem(this: mut<SyntaxBuilder>, events: owned<Completions>, reports: mut<Reports>): boolean {
        design();
    }

    finish(unit: owned<UnitSource>, complete: boolean, reports: mut<Reports>): FileTree | null {
        design();
    }
}
