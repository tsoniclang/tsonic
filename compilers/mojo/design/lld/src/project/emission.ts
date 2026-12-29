/** [lld]
 * Owns: One selection for the whole project, followed by emission against its immutable program.
 * Excludes: Constructing a second assembly or issuing body identities in the target.
 */

import { design } from "../../design.js";
import { type mut, type owned } from "@platform/core";
import { type List } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { OutputOrder } from "../selection/exports.js";
import type { MojoOptions } from "./options.js";
import { MojoFile } from "./files.js";
import { MojoManifest } from "./manifest.js";

export class MojoProject {
    readonly files: List<MojoFile>;
    readonly manifest: MojoManifest;

    constructor(files: owned<List<MojoFile>>, manifest: owned<MojoManifest>) {
        design();
    }
}

export class MojoEmission {
    readonly project: MojoProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<MojoProject | null>, diagnostic: Refusal | null) {
        design();
    }
}

/** [lld] Call selectExports once, preserve the issue and related site on refusal, then borrow assembly.program for emitSelected. */
export function emitProject(assembly: mut<Assembly>, options: MojoOptions): MojoEmission {
    design();
}

export function emitSelected(program: Program, order: OutputOrder, options: MojoOptions): MojoEmission {
    design();
}
