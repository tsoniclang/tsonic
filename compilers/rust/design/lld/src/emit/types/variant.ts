/** [lld]
 * A named application that supplies an arm name remains a declaration in its home.
 * The payload of the arm is still the generic native type.
 * Count the binders of a selected tagged family once for both views and the selected release implementation.
 * Keep the selected physical release of the application when one generic enum represents several applications.
 * One declaration pair per tagged representative. Apply its declared type variables to the payloads of both the value enum and the loan enum. Preserve each applied payload’s original address and storage.
 * Owns: The enum of a union, its loan, and the ways between two unions.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";

export function variant(tree: mut<Tree>, program: Program, union: TypeId, layout: Layout): boolean {
    design();
}
