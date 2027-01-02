/** [lld]
 * Admit every closed provider before grouping. Give shared ExternalForms the full set of resolved links. Equivalence uses
 * declaration and overload with equality on native path, substitutions, passing modes, conversions, safety, result and effects.
 * Shared checks equality within each bucket. For links X, Y, Y the two Y uses share one link even when X appeared first.
 * Give the resolved link to the Call answer. Preserve entry and exported ABI identities independently of body sharing.
 */
/** [lld] Use the named selection’s public type set for both shared types and exports. */
/** [lld]
 * Owns: One selection for the whole project, followed by emission against its immutable program.
 * Excludes: Constructing a second assembly or issuing body identities in the target.
 */

import type { Selection } from "@program/targets/publication/select";
import { design } from "../../design.js";
import type { mut, owned } from "@platform/core";
import type { List } from "@platform/list";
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

/** [lld] Require the selected driver start to be Ordinary with no input or implicit executor and void result. Only refusal.siteOf resolves diagnostic sites. */
function driverProblem(program: Program, selection: Selection): Refusal | null {
    design();
}
