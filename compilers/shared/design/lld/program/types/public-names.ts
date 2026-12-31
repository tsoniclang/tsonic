/** [lld]
 * Owns: Stable names of selected public types and aliases
 * Excludes: Native spelling
 * Include the base, selected declaration, receiver, actuals, selection
 * and ordered inputs when naming a refinement. The spelling of a local
 * alias cannot distinguish two union arms.
 */

import { design } from "../../design.js";
import { type List } from "../../platform/list.js";
import type { ModuleId } from "../../source/project.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Entry, ExportedAlias } from "../rows/boundary.js";
import type { Program } from "../rows/program.js";

export class TypeNames {
    constructor(program: Program, entries: List<Entry>) {
        design();
    }

    selected(root: ModuleId): boolean {
        design();
    }
    code(type: TypeId): string {
        design();
    }
    collided(type: TypeId): boolean {
        design();
    }

    alias(type: TypeId): ExportedAlias | null {
        design();
    }
}
