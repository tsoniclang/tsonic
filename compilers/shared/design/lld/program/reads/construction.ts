/** [lld]
 * Owns: Prove complete first stores in block order
 * Excludes: Grouping native arguments
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type ImplicitlyCopyable, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type Outline } from "../rows/outline.js";
import type { Program } from "../rows/program.js";

export class Store implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly field: uint32;

    constructor(operation: OperationId, field: uint32) {
        design();
    }
}

export class Construction {
    readonly complete: OperationId;

    constructor(complete: OperationId, stores: owned<List<Store>>) {
        design();
    }

    count(): uint32 {
        design();
    }

    at(i: uint32): Store {
        design();
    }
}

export function construction(
    program: Program,
    code: Verified,
    outline: Outline,
    begin: OperationId,
): Construction | null {
    design();
}
