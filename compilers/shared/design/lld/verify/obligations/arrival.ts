/** [lld]
 * Owns: The release order of the fields of an unfinished object
 * Excludes: Named owners
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { type ListId, type ListRow, type Lists } from "../places/lists.js";
import type { Subject, SubjectId } from "../state/subjects.js";

export class Remaining {
    constructor(fields: owned<IdList<Subject>>, sure: owned<Uint32Vector>) {
        design();
    }

    before(this: mut<Remaining>, first: uint32, second: uint32, comparison: SubjectId): void {
        design();
    }

    count(): uint32 {
        design();
    }
    field(position: uint32): SubjectId {
        design();
    }
    open(position: uint32): boolean {
        design();
    }

    latest(): uint32 | null {
        design();
    }

    take(this: mut<Remaining>, lists: mut<Lists>, position: uint32): ListId {
        design();
    }

    rounds(lists: mut<Lists>, result: mut<IdList<ListRow>>): void {
        design();
    }
}

export function ordered(lists: mut<Lists>, rest: owned<Remaining>): ListId {
    design();
}
