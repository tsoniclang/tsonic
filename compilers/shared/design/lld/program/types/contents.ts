/** [lld]
 * Owns: Everything that a value of a type owns, each type once
 * Excludes: What the answer is for
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Layouts } from "./layouts.js";

export function inside(headers: Headers, layouts: Layouts, type: TypeId): IdList<TypeRow> {
    design();
}

export class Contents {
    constructor(headers: Headers, layouts: Layouts, type: TypeId, owing: boolean) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): TypeId {
        design();
    }
}
