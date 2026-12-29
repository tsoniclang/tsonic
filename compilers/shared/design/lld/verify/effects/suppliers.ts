/** [lld]
 * Owns: The one body, or external operation, that a function slot is known to hold (section 4)
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { Call, EvaluationTarget } from "../../core/operations/call.js";
import type { ConstantId } from "../../core/storage/constant.js";
import { type Fillers } from "../../core/bodies/fillers.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow } from "../../platform/core.js";

export function producer(rows: BodyRows, fillers: Fillers, slot: SlotId): Call | null {
    design();
}

export class Suppliers {
    readonly fillers: borrow<Fillers, fillers>;

    constructor(rows: BodyRows, fillers: Fillers) {
        design();
    }

    of(slot: SlotId): ClosureBuild | ConstantId | EvaluationTarget | null {
        design();
    }

    backing(slot: SlotId): SlotId | null {
        design();
    }

    parts(slot: SlotId): IdList<Slot> {
        design();
    }
}
