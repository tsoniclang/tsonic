/** [lld] Infer a list of arguments together, only when the checked input positions and
 * A union payload projection does not determine any argument of its declaring trait.
 * their emitted values determine every declaration slot. Contextual constructors
 * and a projected read type alone never determine their owner. The receiver and
 * method arguments have disjoint scopes. The width of the first is the offset
 * of the second in the declaration. */
import { design } from "../../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import type { Expression } from "../../tree/expression.js";
import type { Source } from "../frame/source.js";

export function ownerCount(page: Source, id: InstanceId): uint32 {
    design();
}

export function inferred(
    tree: Tree,
    page: Source,
    id: InstanceId,
    inputs: Run<Expression>,
    forOwner: boolean,
): boolean {
    design();
}
