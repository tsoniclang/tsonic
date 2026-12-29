/** [lld]
 * Owns: helpers of lowering that write common rows
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type mut, type owned } from "../../platform/core.js";
import type { Block } from "../storage/block.js";
import { Body, BodyRows, type Result } from "./body.js";
import { type LoopId, type ScopeId } from "../storage/marks.js";
import { type Operation, type OperationId, OperationRow } from "../operations/operation.js";
import type { Origin } from "../storage/origin.js";
import { type PlaceId } from "../storage/place.js";
import { type SlotId, type SlotName } from "../storage/slot.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";

export class Builder {
    rows: BodyRows;
    readonly root: ScopeId;

    constructor() {
        design();
    }

    scope(this: mut<Builder>): ScopeId {
        design();
    }
    loop(this: mut<Builder>): LoopId {
        design();
    }

    input(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        design();
    }

    capture(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        design();
    }

    local(
        this: mut<Builder>,
        type: TypeId,
        content: PassingMode,
        name: SlotName | null,
        scope: ScopeId,
        mutable: boolean,
    ): SlotId {
        design();
    }

    result(this: mut<Builder>, type: TypeId, content: PassingMode): SlotId {
        design();
    }

    temporary(this: mut<Builder>, type: TypeId, scope: ScopeId): SlotId {
        design();
    }

    loan(this: mut<Builder>, type: TypeId, access: PassingMode, scope: ScopeId): SlotId {
        design();
    }

    kept(this: mut<Builder>, type: TypeId, content: PassingMode, scope: ScopeId): SlotId {
        design();
    }

    place(this: mut<Builder>, slot: SlotId): PlaceId {
        design();
    }

    append(this: mut<Builder>, block: mut<IdList<OperationRow>>, origin: Origin, operation: Operation): OperationId {
        design();
    }

    finish(this: owned<Builder>, root: Block, result: Result | null): Body {
        design();
    }
}
