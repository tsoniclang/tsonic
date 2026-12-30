/** [lld]
 * Owns: Bind selected keys and project the owner and actuals of nested applications
 * Excludes: Source selection
 * Project the actual supplier once. Return its InstanceKey, interface SlotTarget or the selected
 * primitive witness. Carry the exact numeric domain and overflow policy when applicable. Never
 * reconstruct the primitive from the name of a requirement.
 */

import type { Quotes } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import type { RequirementTarget } from "../../core/operations/call.js";
import type { Projection, ProjectedWitness } from "../../instances/witnesses.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { Specialization } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import type { ResultBindingId } from "../../types/rows/origins.js";
import { type TypeId, type TypeList, type TypeRange } from "../../types/rows/type-rows.js";
import type { Selected } from "../../typing/rows/targets.js";

export function generatedHeader(headers: mut<Headers>, result: TypeId, copy: ResultBindingId | null): CallableHeader {
    design();
}

export function constructedType(target: Selected): TypeId | null {
    design();
}

export function selectedKey(target: Selected, quotes: Quotes | null): InstanceKey {
    design();
}

export function bind(
    headers: mut<Headers>,
    key: InstanceKey,
    site: Span,
    reports: mut<Reports>,
): Specialization | null {
    design();
}

export function appliedHeader(
    bindings: Bindings,
    headers: mut<Headers>,
    key: InstanceKey,
    site: Span,
    reports: mut<Reports>,
): CallableHeader | null {
    design();
}

export function signature(
    bindings: Bindings,
    headers: mut<Headers>,
    key: InstanceKey,
    site: Span,
    reports: mut<Reports>,
): CallableHeader | null {
    design();
}

export function project(
    headers: mut<Headers>,
    context: Specialization,
    enclosing: Quotes | null,
    key: InstanceKey,
    site: Span,
    reports: mut<Reports>,
): InstanceKey | null {
    design();
}

export class Methods implements Projection {
    constructor(bindings: Bindings, headers: mut<Headers>, context: Specialization, site: Span) {
        design();
    }

    bound(target: RequirementTarget): TypeRange {
        design();
    }
    term(range: TypeRange, index: uint32): TypeId {
        design();
    }

    apply(this: mut<Methods>, term: TypeId, reports: mut<Reports>): TypeId | null {
        design();
    }

    method(
        this: mut<Methods>,
        target: RequirementTarget,
        receiver: TypeId,
        wanted: TypeList,
        actuals: TypeList,
        reports: mut<Reports>,
    ): ProjectedWitness | null {
        design();
    }
}
