/** [lld]
 * Owns: Inspection of selected native packages for overloads.
 * Excludes: Visiting executable bodies.
 * Match the open parameters of a returned value against the inputs
 * that supply them. A written lifetime takes precedence. Omit a loan
 * of a copied receiver, but preserve a value carrying its parameters.
 * Complete binding-only signatures before excluding them from automatic projection.
 * Identify constructors before computing effects. Their implicit result has no providers.
 * Use the same providers for the result annotation and escape facts.
 */

import { design } from "../design.js";
import { Item } from "./links";
import { Forms } from "./forms";

export function overload(item: mut<Item>, forms: Forms, row: uint32, tail: string): void {
    design();
}
