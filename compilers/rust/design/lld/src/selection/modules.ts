/** [lld]
 * Owns: Which module becomes which file, and its name in the crate.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { type owned } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { ModuleId } from "@source/project";
import type { Link } from "./links.js";
import type { OutputStructs } from "./structs.js";
import { RustNames } from "./names.js";

export function filePath(id: ModuleId): string {
    design();
}

export class OutputModule {
    readonly id: ModuleId;
    name: string;
    functions: IdList<InstanceKey>;
    arrows: IdList<ClosureKey>;

    constructor(id: ModuleId, name: string) {
        design();
    }
}

export function rootNames(aliases: List<string>, structs: OutputStructs, links: List<Link | null>): RustNames {
    design();
}

export class OutputModules {
    files: List<OutputModule>;

    constructor(program: Program, selection: Selection, roots: owned<RustNames>, prefix: string) {
        design();
    }

    name(id: ModuleId): string {
        design();
    }
}
