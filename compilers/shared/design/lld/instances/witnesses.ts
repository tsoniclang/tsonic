/** [lld]
 * Owns: Project the chosen bound and method arguments and select its recorded implementation
 * Excludes: Searching members by name
 * Share the witness key among all ordinary and computed requirements, including the applied signature
 * when actuals alone cannot distinguish two uses. Retain a chosen NumericOperation including policy,
 * or StringJoin, as a primitive witness. These are answers to an open requirement, never new targets
 * or instructions in the closed body.
 */

import type { NumericOperation } from "../types/domains/operators.js";
import { design } from "../design.js";
import { type RequirementTarget, SlotTarget } from "../core/operations/call.js";
import { type ExternalId, type InstanceId, InstanceKey } from "../core/storage/key.js";
import type { Reports } from "../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { TypeId, TypeList, TypeRange } from "../types/rows/type-rows.js";

export class StringJoin implements ImplicitlyCopyable {}
export type PrimitiveWitness = NumericOperation | StringJoin;
export type ProjectedWitness = InstanceKey | SlotTarget | PrimitiveWitness;
export type SelectedWitness = InstanceId | ExternalId | SlotTarget | PrimitiveWitness;

export class Witnesses {
    constructor() {
        design();
    }

    lookup(target: RequirementTarget): SelectedWitness | null {
        design();
    }

    remember(this: mut<Witnesses>, target: RequirementTarget, answer: SelectedWitness): void {
        design();
    }

    at(target: RequirementTarget): SelectedWitness {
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
    ): ProjectedWitness | null;
}

export function witness<P extends Projection>(
    projection: mut<P>,
    target: RequirementTarget,
    reports: mut<Reports>,
): ProjectedWitness | null {
    design();
}
