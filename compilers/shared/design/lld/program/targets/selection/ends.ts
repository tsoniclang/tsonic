/** [lld]
 * Owns: Prove environment-free function types and settle their effect on release work in the selected output
 * Excludes: Erasing explicit native storage or changing the verified program
 */

import { design } from "../../../design.js";
import { type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { type mut } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import type { TypeContents } from "../../types/type-contents.js";
import type { Dispatch } from "./dispatch.js";

export class SelectedEnds {
    constructor(program: Program, bodies: BodyList, contents: TypeContents, dispatch: Dispatch, outside: Outside) {
        design();
    }

    environmentFree(type: TypeId): boolean {
        design();
    }
    visible(type: TypeId): boolean {
        design();
    }
    throws(type: TypeId): boolean {
        design();
    }

    spread(contents: TypeContents, active: mut<Uint32Vector>): void {
        design();
    }
}
