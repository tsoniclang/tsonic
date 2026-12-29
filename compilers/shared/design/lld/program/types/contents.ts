/** [lld]
 * Owns: Everything that a value of a type owns, each type once
 * Only transfer queries follow pure type exposure. Stored values and pending deliveries participate in ownership duties.
 * Excludes: What the answer is for
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Duty } from "../../verify/state/evidence.js";
import type { Layouts } from "./layouts.js";

// Include hidden and exposed arguments for transfer. A host call exposes only visible parts.
export function inside(headers: Headers, layouts: Layouts, type: TypeId, hidden: boolean): IdList<TypeRow> {
    design();
}

export class Contents {
    // Follow all storage with null, finish obligations with dutyFinish, and cleanup with dutyRelease.
    // A raw block leaves its element ends to explicit operations. Its own cleanup sees no elements.
    constructor(headers: Headers, layouts: Layouts, type: TypeId, only: Duty | null) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): TypeId {
        design();
    }
}
