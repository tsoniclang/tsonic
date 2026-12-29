/** [lld]
 * Owns: The body read for both host and device code.
 * Excludes: Program body tables, substitution and verification pools.
 */

import { design } from "../../../design.js";
import type { borrow, uint32 } from "@platform/core";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";

/** [lld] Return selection.body(number, domain). Use the selected device number directly in its domain. Borrow only within this selection. */
export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    design();
}
