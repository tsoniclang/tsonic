/** [lld]
 * Owns: Attach an emitted closure routine to its native environment.
 * Excludes: Reading code from the closure declaration.
 */

import { design } from "../../../design.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { mut } from "@platform/core";
import type { Routine } from "../../tree/routine.js";
import type { Link } from "../frame/link.js";

/** [lld] Use signature.captures, environmentFree and the selected invocation convention. Reuse the already written routine. */
export function writeClosure(link: mut<Link>, body: SelectedBody, routine: Routine): void {
    design();
}
