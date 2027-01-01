import type { Program } from "@program/rows/program";
import type { owned } from "@platform/core";
import type { Cleanup } from "@program/targets/control/cleanup";
/** [lld]
 * Owns: The body read for both host and device code.
 * Excludes: Program body tables, substitution and verification pools.
 */

import { design } from "../../../design.js";
import type { borrow, uint32 } from "@platform/core";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";

/** [lld] Return selection.body(number, domain). Use the selected device number directly in its domain. Borrow only within this selection. */
export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    design();
}

/** [lld] Immutable inputs shared by nested visits. Keep loans of nodes and projected entries independent of mutations to the output frame. */
export class Reading {
    readonly program: borrow<Program, program>;
    readonly body: borrow<SelectedBody, body>;
    readonly cleanup: Cleanup;
    constructor(program: Program, body: SelectedBody, cleanup: owned<Cleanup>) {
        design();
    }
}
