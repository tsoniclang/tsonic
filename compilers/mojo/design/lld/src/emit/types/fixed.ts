/** [lld]
 * Owns: Selected device closure layout.
 * Excludes: Matching fixed suppliers against slot numbers or captured operations.
 */

import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { mut, uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Type } from "../../tree/type.js";
import type { DeviceCapture } from "@program/targets/selection/demand";
import type { ClosureId } from "@core/storage/key";

/** [lld] Declare the closed device environment for the selected number and captured types. */
export function fixedForm(link: mut<Link>, device: uint32): Id<Type> {
    design();
}

/** [lld] Read the selected device binding at the capture position. A supplier names its layout even if it has no invocation. Use the closed field type for data. */
export function fixedCapture(link: mut<Link>, device: uint32, position: uint32): Id<Type> {
    design();
}

/** [lld] Read the closed field type, access and optional nested layout. */
export function capture(link: Link, device: uint32, position: uint32): DeviceCapture {
    design();
}

/** [lld] Write each retained environment by layout with its original closure, including never-called captures. */
export function fixedLayout(link: mut<Link>, layout: uint32): Id<Type> {
    design();
}

/** [lld] Select the native environment only for a fixed device closure with captures. */
export function environment(link: Link, fixed: uint32): ClosureId | null {
    design();
}
