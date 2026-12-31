/** [lld]
 * Owns: Selected device closure layout.
 * Excludes: Matching fixed suppliers against slot numbers or captured operations.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { ClosureId } from "@core/storage/key";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";

/** [lld] Select the native environment only for a fixed device closure with captures. */
export function environment(link: Link, fixed: uint32): ClosureId | null {
    design();
}

/** [lld] One field of the fixed value that a device body receives. `layout` names a nested fixed value. */
export class FixedField implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly owned: boolean;
    readonly layout: uint32 | null;

    constructor(type: TypeId, owned: boolean, layout: uint32 | null) {
        design();
    }
}

/** [lld] Read a field of a fixed layout that the checked kernels list. */
export function storedField(link: Link, fixed: uint32, position: uint32): FixedField {
    design();
}

/** [lld] Read the closed field type, access and optional nested layout. */
export function capture(link: Link, device: uint32, position: uint32): FixedField {
    design();
}
/** [lld] Read the selected device binding at the capture position. A supplier names its layout even if it has no invocation. Use the closed field type for data. */
export function fixedCapture(link: mut<Link>, device: uint32, position: uint32): Id<Type> {
    design();
}
/** [lld] Declare the closed device environment for the selected number and captured types. */
export function fixedForm(link: mut<Link>, device: uint32): Id<Type> {
    design();
}
/** [lld] Write each retained environment by layout with its original closure, including never-called captures. */
export function fixedLayout(link: mut<Link>, layout: uint32): Id<Type> {
    design();
}
