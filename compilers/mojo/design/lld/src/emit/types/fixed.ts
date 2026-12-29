/** [lld]
 * Owns: Selected device closure layout.
 * Excludes: Matching fixed suppliers against slot numbers or captured operations.
 */

import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { mut, uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Type } from "../../tree/type.js";
import type { SelectedBody } from "@program/targets/control/bodies";

/** [lld] Declare the closed device environment for the selected number and captured types. */
export function fixedForm(link: mut<Link>, device: SelectedBody): Id<Type> {
    design();
}

/** [lld] Read device.binding(device.signature.captures[position]).supplier. Use its invocation in Device for a fixed capture, otherwise use the binding type. Preserve the device ABI. */
export function fixedCapture(link: mut<Link>, device: SelectedBody, position: uint32): Id<Type> {
    design();
}
