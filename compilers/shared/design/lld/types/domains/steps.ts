/** [lld]
 * Owns: one step of a path of loans, and the record types of the source with their sets of names
 * Excludes: the type of a field
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { OrderedPositions } from "../../base/order/order.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";

export class RecordNames implements ImplicitlyCopyable {
    readonly set: uint32;
    readonly start: uint32;
    readonly count: uint32;

    constructor(set: uint32, start: uint32, count: uint32) {
        design();
    }
}

export class LoanStep {}

export type StepId = Id<LoanStep>;
export type StepList = IdList<LoanStep>;

export function declaredStep(field: DeclarationId): StepId {
    design();
}
export function namedStep(names: RecordNames, position: uint32): StepId {
    design();
}

export function declaredField(step: StepId): DeclarationId | null {
    design();
}

export function nameRow(step: StepId): uint32 | null {
    design();
}

export function recordPosition(step: StepId, names: RecordNames): uint32 | null {
    design();
}

export class RecordSites {
    constructor() {
        design();
    }

    add(this: mut<RecordSites>, site: NodeId, names: RecordNames, order: OrderedPositions): void {
        design();
    }

    at(site: NodeId): RecordNames | null {
        design();
    }

    written(site: NodeId, position: uint32): uint32 {
        design();
    }
}
