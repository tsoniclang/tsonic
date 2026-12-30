/** [lld]
 * Owns: Propagate task starts and marked uses to callers of selected code, calls through values and ends
 * Keep the source scope with the graph. Pass its demand index on queries
 * with original constant numbers. Whole-program queries use no index.
 * Excludes: Selecting entries
 */

import { design } from "../../design.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import { type Reached } from "./selection/invocations.js";
import type { Facts } from "./selection/facts.js";

export type { Reached } from "./selection/invocations.js";

export class Callers {
    constructor(program: Program, scope: BodyList | Facts) {
        design();
    }

    startsTask(): Reached {
        design();
    }
    uses(constants: Uint32Vector, externals: Uint32Vector): Reached {
        design();
    }
}

export function startsTask(program: Program, selection: Facts): Reached {
    design();
}

export function uses(program: Program, selection: Facts, constants: Uint32Vector, externals: Uint32Vector): Reached {
    design();
}
