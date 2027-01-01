/** [lld]
 * Owns: One selection from the published assembly and device admission.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import type { mut } from "@platform/core";
import { design } from "../../design.js";
import { type owned } from "@platform/core";

import type { Assembly, Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";

import { type Selection } from "@program/targets/publication/select";
import { Providers } from "./links.js";
import type { RustOptions } from "./options.js";
import { OutputStructs } from "./structs.js";

export class Selected {
    readonly selection: Selection;
    readonly providers: Providers;
    structs: OutputStructs;

    constructor(program: Program, selection: owned<Selection>, providers: owned<Providers>) {
        design();
    }
}

/** [lld] Call select once. Keep SelectionIssue.site and related. Reject device requirements before provider supply. */
export function selectExports(assembly: mut<Assembly>, options: RustOptions): Selected | Refusal {
    design();
}
