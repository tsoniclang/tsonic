/** [lld]
 * Use the selected alias origin as the home of a retained record family when supplied.
 * Include the module of a selected unique application alias in addition to the nominal declaration.
 * Register and emit a generic definition in its declaring module, independently of closed aliases.
 * Owns: Which module becomes which file, and its name in the crate.
 * Use the checked path for the physical file and the root instance for its
 * logical scope. Intern each original directory under its parent once. Reserve
 * authored components first. Prefer the directory in a file/directory collision.
 * A selected file with that exact source stem owns the directory. Attach
 * each child once to its nearest such file with the relative path and name.
 * Use a distinguishing suffix for unrelated stems with a common spelling.
 * Apply Rust keyword escaping after the module prefix and punctuation rules.
 * Store the full scoped name on OutputModule so call sites use the same plan.
 * Keep each struct end with its declaration. The list can contain several ends for a parametric declaration.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import {
    type Module,
    type NativeAlias,
    type StaticValue,
    type Struct,
    type StructEnd,
    type Trait,
    type SliceView,
} from "../tree/item.js";
import { type borrow, type mut, type owned, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { ModuleId } from "@source/project";
import type { Families } from "../layout/definitions.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Link } from "./links.js";
import type { RustOptions } from "./options.js";
import type { OutputStructs } from "./structs.js";
import type { Selected } from "./exports.js";
import { RustNames } from "./names.js";

export class OutputModule {
    readonly id: ModuleId;
    declarations: List<Struct | StructEnd | NativeAlias | Trait | SliceView | StaticValue>;
    path: string;
    name: string;
    parent: uint32 | null;
    relative: Module | null;
    children: List<Module>;
    functions: IdList<InstanceKey>;
    arrows: IdList<ClosureKey>;

    constructor(id: ModuleId, name: owned<string>, path: owned<string>) {
        design();
    }
}

export function rootNames(aliases: List<string>, structs: OutputStructs, links: List<Link | null>): RustNames {
    design();
}

export class OutputModules {
    readonly styleNames: boolean;
    /** [lld] The Rust components after collision resolution determine relative physical paths, inline scopes and the manifest. Full paths of the file modules. Imports stop at the item immediately below the deepest of these scopes. */
    files: List<OutputModule>;

    constructor(program: Program, output: Selected, families: Families, roots: owned<RustNames>, options: RustOptions) {
        design();
    }

    /** [lld] Keep only the declaration in its home. Fields, bodies and usage belong to the single type tree. */
    declare(
        this: mut<OutputModules>,
        id: ModuleId,
        row: Struct | StructEnd | NativeAlias | Trait | SliceView | StaticValue,
    ): void {
        design();
    }

    name(id: ModuleId): borrow<string, this> {
        design();
    }
}

/** [lld] Resolve a shared nominal family at its declaration before applying module names. */
export function definitionHome(
    program: Program,
    selection: Selection,
    families: Families,
    type: TypeId,
): ModuleId | null {
    design();
}
