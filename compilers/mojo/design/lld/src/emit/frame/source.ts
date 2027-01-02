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
import type { WrittenDefinitions } from "@program/targets/needs/supply";

/** [lld] Resolve the published body for this definition, including an arrow, in its admitted domain. Borrow from this publication only. */
export function selectedBody(
    written: WrittenDefinitions,
    number: uint32,
    domain: Domain,
): borrow<SelectedBody, written> {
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
