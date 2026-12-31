/** [lld]
 * Owns: Whether a value of one type can have a place in it that a loan of another type refers to, also in lasting
 *   storage
 * Data and work: A closed native class with no type arguments contributes hidden places unless
 *   the complete external signatures exclude it as a lender and a loan type is given. The
 *   exclusion concerns the source, independent of type parameters in the requested loan.
 *   Test the place itself and every declared field, including private loans, against all
 *   possible instances of the request. Unknown loan types, parameterized native sources
 *   and incomplete external evidence still admit every hidden placement.
 *   In the same traversal record whether a path to the requested type passes
 *   through the contents of UnsafeCell. Distinguish that path in the visited set.
 *   Keep it possible for unknown storage. A read loan alone grants no mutation.
 *   A known place can match a record only if each required field name is
 *   present. Use the declared field lookup, without resolving types or
 *   excluding hidden native places and unknown instantiations.
 * Excludes: Regions and loans
 */

import { design } from "../../design.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type Kind } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Placing } from "../../verify/state/evidence.js";

export function lastingKind(kind: Kind): boolean {
    design();
}

export function fits(bindings: Bindings, headers: Headers, place: TypeId, seen: TypeId): boolean {
    design();
}

export function placingOf(bindings: Bindings, headers: Headers, outer: TypeId, seen: TypeId | null): Placing {
    design();
}
