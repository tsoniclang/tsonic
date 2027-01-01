/** [lld]
 * Owns: Imported names by consuming file and selected declaration.
 * Reject reserved alias suggestions before the import planner chooses a consumer spelling.
 * Use LocalSpelling.text only for an explicit rename. Leave the emitted name to the planner otherwise.
 * Excludes: Parsing imports, inventing aliases from the text of calls or selecting items.
 */
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Selected } from "../selection/exports.js";
import type { OutputModules } from "../selection/modules.js";
import type { Layout } from "../layout/layout.js";
import type { ImportNames } from "../printer/modules/imports.js";

/** [lld] Index each emitted declaration by its qualified path once. Resolve an import for the requesting module, using the declared origin or closed type. Keep support paths outside this index. */
export class References implements ImportNames {
    constructor(program: Program, modules: OutputModules, selected: Selected, layout: Layout) {
        design();
    }
    scope(prefix: string): boolean {
        design();
    }
    preferred(prefix: string, path: string): string | null {
        design();
    }
    distinguish(path: string, parent: string, name: string): string {
        design();
    }
}
