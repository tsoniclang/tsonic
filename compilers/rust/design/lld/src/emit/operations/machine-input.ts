/** [lld]
 * Owns: Admitted native arguments for a selected machine operation.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { MachineTarget } from "@core/operations/machine";
import { type mut, type uint32 } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export function machineValue(
    tree: mut<Tree>,
    target: MachineTarget,
    index: uint32,
    value: Id<Expression>,
): Id<Expression> {
    design();
}
