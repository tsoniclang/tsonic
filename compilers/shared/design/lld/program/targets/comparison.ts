/** [lld]
 * Compare two selections from the same retained template. Positions are local to each
 * body. The source stamp supplies corresponding syntax and ordering. Require the same
 * selected storage, argument delivery, control outcomes and static dispatch under the
 * current partition. Reject missing correspondence, unsupported rows and hidden cleanup.
 * A changed operand save or a different exit is enough to retain a concrete copy.
 */
import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./control/select.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export class Comparison {
    constructor(program: Program, selected: Selection, layouts: Uint32Vector, routines: Uint32Vector) {
        design();
    }
    layout(first: TypeId, second: TypeId): boolean {
        design();
    }
    routine(first: InstanceId, second: InstanceId): boolean {
        design();
    }
}
