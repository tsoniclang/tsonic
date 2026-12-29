/** [lld]
 * Owns: Project the chosen bound and method arguments and select its recorded implementation
 * Excludes: Searching members by name
 */

import { design } from "../design.js";
import { type RequirementTarget, SlotTarget } from "../core/operations/call.js";
import { type ExternalId, type InstanceId, InstanceKey } from "../core/storage/key.js";
import type { Reports } from "../diagnostics/reports.js";
import { type mut, type uint32 } from "../platform/core.js";
import type { TypeId, TypeList, TypeRange } from "../types/rows/type-rows.js";

export class Witnesses {
    constructor() {
        design();
    }

    lookup(target: RequirementTarget): InstanceId | ExternalId | SlotTarget | null {
        design();
    }

    remember(this: mut<Witnesses>, target: RequirementTarget, answer: InstanceId | ExternalId | SlotTarget): void {
        design();
    }

    at(target: RequirementTarget): InstanceId | ExternalId | SlotTarget {
        design();
    }
}

export interface Projection {
    bound(target: RequirementTarget): TypeRange;
    term(range: TypeRange, index: uint32): TypeId;
    apply(this: mut<this>, term: TypeId, reports: mut<Reports>): TypeId | null;
    method(
        this: mut<this>,
        target: RequirementTarget,
        receiver: TypeId,
        wanted: TypeList,
        actuals: TypeList,
        reports: mut<Reports>,
    ): InstanceKey | SlotTarget | null;
}

export function witness<P extends Projection>(
    projection: mut<P>,
    target: RequirementTarget,
    reports: mut<Reports>,
): InstanceKey | SlotTarget | null {
    design();
}
