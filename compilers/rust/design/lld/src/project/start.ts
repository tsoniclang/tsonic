/** [lld]
 * Owns: StartModule for main.rs or lib.rs.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { Layout } from "../layout/layout.js";
import { Start } from "../tree/item.js";

export function startModule(main: InstanceId, layout: Layout): Start {
    design();
}
