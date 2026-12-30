/** [lld]
 * Owns: One native field or child end for a selected type.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { TypeId } from "@types/rows/type-rows";
import { type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

export function schedule(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    type: TypeId,
    out: mut<IdList<Statement>>,
): boolean {
    design();
}

export function descendingField(program: Program, layout: Layout, type: TypeId): uint32 | null {
    design();
}
