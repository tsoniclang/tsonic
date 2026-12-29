import { design } from "../../design.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import { type Reached } from "./selection/invocations.js";
import type { Selection } from "./selection/selection.js";
export type { Reached } from "./selection/invocations.js";
export class Callers {
    constructor(program: Program, scope: BodyList | Selection) {
        design();
    }
    startsTask(): Reached {
        design();
    }
    uses(constants: Uint32Vector, externals: Uint32Vector): Reached {
        design();
    }
}
export function startsTask(program: Program, selection: Selection): Reached {
    design();
}
export function uses(
    program: Program,
    selection: Selection,
    constants: Uint32Vector,
    externals: Uint32Vector,
): Reached {
    design();
}
