/** [lld]
 * Owns: The native module of a selected kernel binding.
 * Excludes: Numbering host or device bodies and selecting their suppliers.
 */
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { ModuleId } from "@source/project";

/** [lld] Use the original declaration of body.id for module placement. Do not interpret a specialized host number as an instance id. */
export function homeOf(program: Program, body: SelectedBody): ModuleId {
    design();
}
