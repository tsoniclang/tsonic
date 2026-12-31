/** [lld]
 * Owns: The forms in which a place holds a value, a loan or a change, and the conversions between them.
 * Excludes: The locals of a body.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import type { Type } from "../../tree/type.js";

/** [lld] Native carrier for the selected passing mode. */
class Held implements ImplicitlyCopyable {
    readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: Held): boolean {
        design();
    }
}

export type { Held };

/** [lld] Direct value or projected register address. */
export const heldValue = new Held("value");

/** [lld] Immutable native loan. */
export const heldRead = new Held("read");

/** [lld] Mutable native loan. */
export const heldChange = new Held("change");

/** [lld] Choose the native carrier from mode, layout and device register form. */
export function heldAs(link: Link, type: TypeId, content: PassingMode): Held {
    design();
}

/** [lld] Read PlaceForm.projection. Reuse a projected pointer only with equal loan mode. Otherwise form the required carrier. The helper result has the original origin. Reuse an existing matching projection without reborrowing it through a wildcard. */
export function holding(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    design();
}

/** [lld] The inverse of holding. Read a stored pointer at the native use site, retaining its identity and mutability in the projection. Whole loans are already the value. Native parameters that bind a place directly need no conversion. */
export function exposed(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    design();
}

/** [lld] Name the Boolean field with the published scope and guard coordinates. */
export function flagField(scope: uint32, position: uint32): string {
    design();
}

/** [lld] A frame field is declared with Self origins. The maker and every caller use one exact specialization. When the field has origins use the standard compile-time checked rebind to expose that same concrete field by reference inside a generic method. No pointer conversion or change of ownership. A field without origins is already concrete. */
export function concreteField(link: mut<Link>, type: Id<Type>, place: ExpressionId): ExpressionId {
    design();
}
