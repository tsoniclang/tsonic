/** [lld]
 * Reserve all source fields per record before selecting any escaped spelling.
 * Owns: One output using a single selection and its published program.
 * Propagate the thread implementation module boundary to its parent while retaining safe sibling modules.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../design.js";
import { type mut, type owned } from "@platform/core";
import { type List } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { type Selected } from "../selection/exports.js";
import type { RustOptions } from "../selection/options.js";
import { RustFile } from "../printer/files.js";
import { RustManifest } from "./manifest.js";

export class RustProject {
    readonly files: List<RustFile>;
    readonly manifest: RustManifest;

    constructor(files: owned<List<RustFile>>, manifest: owned<RustManifest>) {
        design();
    }
}

export class RustEmission {
    readonly project: RustProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<RustProject | null>, diagnostic: Refusal | null) {
        design();
    }
}

export function emitProject(assembly: mut<Assembly>, options: RustOptions): RustEmission {
    design();
}

export function emitSelected(program: Program, options: RustOptions, output: mut<Selected>): RustEmission {
    design();
}
