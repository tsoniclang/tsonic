/** [lld]
 * Owns: Map selected driver operations to closed calls.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { Refusal } from "@program/targets/refusal";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "../types/typing.js";

/** [lld] Give subscription inputs the content lifetime selected on the installer. Keep registration bounded. */
export function driverCalls(tree: mut<Tree>, forms: Forms): Refusal | null {
    design();
}
