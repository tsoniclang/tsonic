/** [lld]
 * Owns: Ordered uses of operations and cleanup actions from their operands and destinations
 * Excludes: support and duration
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { OperationId } from "../operations/operation.js";
import type { PlaceId } from "../storage/place.js";
import type { Body } from "./body.js";
import { type ActionId, type Work } from "./release.js";
import { type Facts, type Recipient, type Subject, type UseAction } from "./verified.js";

export class OperandUse implements ImplicitlyCopyable {
    readonly action: UseAction;
    readonly subject: Subject;
    readonly recipient: Recipient;
    readonly access: PassingMode;

    constructor(action: UseAction, subject: Subject, recipient: Recipient, access: PassingMode) {
        design();
    }
}

export function orderedUses(body: Body, id: OperationId): List<OperandUse> {
    design();
}

export function endUses(place: PlaceId): List<OperandUse> {
    design();
}

export function endType(body: Body, facts: Facts, work: Work): TypeId | null {
    design();
}

export function orderedActionUses(body: Body, facts: Facts, id: ActionId): List<OperandUse> {
    design();
}
