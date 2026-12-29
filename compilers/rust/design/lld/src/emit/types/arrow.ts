/** [lld]
 * Owns: The code of an arrow.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "./typing.js";

export function arrow(tree: mut<Tree>, forms: Forms, id: TypeId): boolean {
    design();
}
