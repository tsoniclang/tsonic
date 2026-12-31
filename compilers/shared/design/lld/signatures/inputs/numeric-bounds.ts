/** [lld]
 * Owns: validating the element domain of a packed library declaration and its
 * operations. Use scalarChoices on the declared element. Require a nonempty
 * wholly numeric domain for a packed carrier or vector role. A pointer role
 * promising arbitrary plain elements must admit that full domain.
 * Excludes: parsing any bound, deriving scalar alternatives or deciding admission.
 */

import { design } from "../../design.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";

export function vectorElements(types: Types, element: Subject): boolean {
    design();
}
