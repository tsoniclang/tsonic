/** [lld]
 * Owns: Combine end facts with the storage work of a writer
 * Excludes: Choosing the checked end
 */

import { design } from "../../design.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./selection/selection.js";

export class Releasing {
    constructor(program: Program, selected: Selection, own: Uint32Vector) {
        design();
    }

    has(type: TypeId): boolean {
        design();
    }

    throws(type: TypeId): boolean {
        design();
    }
    hookThrows(type: TypeId): boolean {
        design();
    }
    group(type: TypeId): uint32 | null {
        design();
    }
}
