/** [lld]
 * Owns: `Delivery`
 * Excludes: choosing a function for a slot
 */

import { design } from "../../design.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { InstanceKey } from "./key.js";
import type { Run, ProgramPool } from "./run.js";

export class Delivery implements ImplicitlyCopyable {
    readonly concrete: TypeId;
    readonly seen: TypeId;
    readonly functions: Run<InstanceKey, ProgramPool>;

    constructor(concrete: TypeId, seen: TypeId, functions: Run<InstanceKey, ProgramPool>) {
        design();
    }
}
