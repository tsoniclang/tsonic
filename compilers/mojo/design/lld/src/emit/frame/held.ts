/** [lld] An owned value, a descriptor of borrowed text, a read pointer and a mutable pointer are separate storage forms. To store a text read, lend its bytes or pass the existing descriptor. Exposing the stored descriptor identifies the expression as a span and emits no dereference. */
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
import type { Intrinsic } from "../../tree/intrinsic.js";
import type { Binding } from "../../tree/binding.js";
import type { Inferred, Variable } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

/** [lld] Native carrier for the selected passing mode. */
class Held implements ImplicitlyCopyable {
    readonly label: string;
    constructor(label: string, parameter: Id<Type> | null) {
        this.label = label;
    }
    same(other: Held): boolean {
        design();
    }
}

export type { Held };

/** [lld] Direct value or projected register address. */
export const heldValue = new Held("value", null);

/** [lld] Immutable native loan. */
export const heldRead = new Held("read", null);

export const heldSpan = new Held("span", null);

/** [lld] Mutable native loan. */
export const heldChange = new Held("change", null);

/** [lld] Choose the native carrier from mode, layout and device register form. */
export function heldAs(link: Link, type: TypeId, content: PassingMode): Held {
    design();
}

/** [lld] Read PlaceForm.projection. Reuse a projected pointer only with equal loan mode. Otherwise form the required carrier. The helper result has the original origin. Reuse an existing matching projection without reborrowing it through a wildcard. */
export function holding(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    design();
}

/** [lld] The value in the declared type of a variable, without a copy. The types differ only in their origins. */
export function converted(link: mut<Link>, type: Id<Type>, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The origin of a loan that an expression makes: origin_of(owner) for lend(owner), type_of(loan).origin for every other loan. The loan needs no variable. */
export function originOf(link: mut<Link>, loan: ExpressionId): ExpressionId {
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

/** [lld] Write the standard rebind for a place or rebind_var for an owned value. The Mojo compiler checks that both types are equal except for their origins. Use it where a constructor stores a loan of a record with origins of its own, and where an owned value enters a native entry with one closed signature. */
export function rebound(link: mut<Link>, name: Intrinsic, type: Id<Type>, place: ExpressionId): ExpressionId {
    design();
}

/** [lld] The declaration of a local with its first value. Mojo infers the origins from that value. A local that receives another loan later needs a declared type. */
export function initialized(
    link: Link,
    name: Id<Binding>,
    type: Id<Type>,
    value: ExpressionId,
    changes: boolean,
): Variable | Inferred {
    design();
}

/** [lld] The same for a slot whose declared type can be a parameter. */
export function heldOf(link: mut<Link>, source: TypeId | null, type: TypeId, content: PassingMode): Held {
    design();
}

/** [lld] How a value is held that is written already. A loan of a parameter says so itself. */
export function heldNow(link: Link, value: ExpressionId, type: TypeId, content: PassingMode): Held {
    design();
}

/** [lld] A closed caller uses the address of a whole union. The parameter in an open caller and in the open result retains ReadOf and its origin. */
export function resultHeld(held: Held, whole: boolean): Held {
    design();
}
