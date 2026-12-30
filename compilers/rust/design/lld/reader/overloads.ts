/** [lld]
 * Owns: Inspection of selected native packages for overloads.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Item } from "./links";
import { Forms } from "./forms";

export function overload(item: mut<Item>, forms: Forms, row: uint32, tail: string): void {
    design();
}
