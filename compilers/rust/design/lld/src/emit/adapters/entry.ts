/** [lld]
 * Owns: Bind the lifetimes of public results.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { Entry } from "@program/rows/boundary";
import { type Refusal } from "@program/targets/refusal";
import { type mut } from "@platform/core";
import { Export } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "../types/typing.js";

export function entryPoint(tree: mut<Tree>, forms: Forms, entry: Entry, alias: string): Export | Refusal {
    design();
}
