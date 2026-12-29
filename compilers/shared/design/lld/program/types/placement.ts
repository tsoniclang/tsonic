/** [lld]
 * Owns: Whether a value of one type can have a place in it that a loan of another type refers to, also in lasting
 *   storage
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

export function fits(headers: Headers, place: TypeId, seen: TypeId): boolean {
    design();
}

export function placingOf(bindings: Bindings, headers: Headers, outer: TypeId, seen: TypeId | null): Placing {
    design();
}
