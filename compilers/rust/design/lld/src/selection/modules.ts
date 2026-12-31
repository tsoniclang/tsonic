/** [lld]
 * Owns: Which module becomes which file, and its name in the crate.
 * Use the checked path for the physical file and the root instance for its
 * logical scope. Intern each original directory under its parent once. Reserve
 * authored components first. Prefer the directory in a file/directory collision.
 * A file uses the Module suffix if its stem is a directory or a reserved root.
 * Apply Rust keyword escaping after the module prefix and punctuation rules.
 * Store the full scoped name on OutputModule so call sites use the same plan.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import type { NativeAlias, Struct, Trait, SliceView } from "../tree/item.js";
import { type mut, type owned } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { ModuleId } from "@source/project";
import type { Link } from "./links.js";
import type { RustOptions } from "./options.js";
import type { OutputStructs } from "./structs.js";
import type { TextIndex } from "@base/text/text-index";
import { RustNames } from "./names.js";

export class OutputModule {
    readonly id: ModuleId;
    declarations: List<Struct | NativeAlias | Trait | SliceView>;
    path: string;
    name: string;
    functions: IdList<InstanceKey>;
    arrows: IdList<ClosureKey>;

    constructor(id: ModuleId, name: string, path: string) {
        design();
    }
}

export function rootNames(aliases: List<string>, structs: OutputStructs, links: List<Link | null>): RustNames {
    design();
}

export class OutputModules {
    readonly styleNames: boolean;
    /** [lld] The Rust components after collision resolution determine relative physical paths, inline scopes and the manifest. Full paths of the file modules. Imports stop at the item immediately below one of these scopes. */
    scopes: TextIndex;
    files: List<OutputModule>;

    constructor(
        program: Program,
        selection: Selection,
        structs: OutputStructs,
        roots: owned<RustNames>,
        options: RustOptions,
    ) {
        design();
    }

    /** [lld] Keep only the declaration in its home. Fields, bodies and usage belong to the single type tree. */
    declare(this: mut<OutputModules>, id: ModuleId, row: Struct | NativeAlias | Trait | SliceView): void {
        design();
    }

    name(id: ModuleId): string {
        design();
    }
}
