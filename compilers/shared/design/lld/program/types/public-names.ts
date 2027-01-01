/** [lld]
 * Use copy followed by the closed owner stem for an implicit copy routine. A module pattern without a name uses initialize. Preserve absent source identifiers.
 * The source layer assigns one logical package spelling to all modules of an instance. Keep the full instance for identity and linking.
 * Emit relative paths from logical package and module components. Protect empty and relative components, remove only the final .ts.
 * Count aliases of a closed nominal application by declaration, independently of exports and imports. With more than one, keep the nominal spelling and home. A sole alias supplies the short and long forms and its defining module. Test visibility from the consuming module before using this spelling. The nominal definition always uses its layout name and origin.
 * For other closed classes and structural types choose a selected public alias, then a local alias, then the class name or canonical field names. Break ties by package instance, logical file and source order. Use the defining module even for a re-export.
 * Build stems in type dependency order. Join closed argument names with underscores and bound generated stems to 96 Unicode scalars while building. Never shorten an authored name alone. Identity codes remain separate.
 * The target reserves actual names before choosing suffixes in its native scope. Use a plain name when alone. Number duplicate generated names from one and additional names beside an authored one from two.
 * Owns: Stable names of selected public types and aliases
 * Excludes: Native spelling
 * Include the base, selected declaration, receiver, actuals, selection
 * and ordered inputs when naming a refinement. The spelling of a local
 * alias cannot distinguish two union arms.
 */

import type { borrow } from "../../platform/core.js";
import type { InstanceId } from "../../core/storage/key.js";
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

    /** [lld] Logical package and module path with slash separators and no source extension. */
    path(module: ModuleId): borrow<string, this> {
        design();
    }
    /** [lld] The defining module of the preferred spelling, if one exists. */
    home(type: TypeId): ModuleId | null {
        design();
    }
    /** [lld] The short form where no other application of the declaration meets it. */
    plainType(type: TypeId): borrow<string, this> {
        design();
    }
    /** [lld] Preferred type spelling, including arguments for distinguishing applications. */
    type(type: TypeId): borrow<string, this> {
        design();
    }
    /** [lld] Name of a function or method with its own closed arguments. */
    instance(id: InstanceId): borrow<string, this> {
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

    /** [lld] The sole alias of a closed nominal application if exported or declared in from. Otherwise spell the application. */
    applicationAlias(type: TypeId, from: ModuleId): string | null {
        design();
    }

    /** [lld] Selected public export, independent of the spelling of a reference. */
    alias(type: TypeId): ExportedAlias | null {
        design();
    }
}
