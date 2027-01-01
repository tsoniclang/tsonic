/** [lld]
 * Use the selected field end of the entire layout family. At a native field end, explicitly drop the field at the scheduled position. No runtime release bound is needed for that field.
 * Owns: One native field or child end for a selected type.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import { type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { TypeId } from "@types/rows/type-rows";
import { type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

/** [lld]
 * Write the end of each field, the parts of the language first. A field of a group goes on the work stack of that group. A loan and a
 * field without an end of its own get no step: Rust drops what stays in the value.
 */
export function schedule(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    type: TypeId,
    out: mut<IdList<Statement>>,
): boolean {
    design();
}
