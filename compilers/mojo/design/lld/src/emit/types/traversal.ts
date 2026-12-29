/** [lld]
 * Owns: The native producer interface and request entry.
 * Excludes: Scanning consumers, emitting a second producer body or guessing a unique maker.
 */

import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { mut, uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Routine } from "../../tree/routine.js";

/** [lld] Name a stored input in declaration order. */
export function inputField(position: uint32): string {
    design();
}

/** [lld] Use the existing producer step. Provide request and early close with the selected input, item and owner conventions. */
export function traversal(link: mut<Link>, body: SelectedBody, step: Routine): void {
    design();
}
