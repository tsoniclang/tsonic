/** [lld]
 * Owns: Names of selected host variants.
 * Excludes: Determining a forwarding destination from a proof body.
 */

import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { SelectedKernels } from "@program/targets/control/select";
import type { ModuleId } from "@source/project";

export class HostInstances {
    constructor(program: Program, selected: SelectedKernels) {
        design();
    }

    at(body: uint32, index: uint32): uint32 | null {
        design();
    }
}

export function homeOf(program: Program, body: uint32): ModuleId {
    design();
}
