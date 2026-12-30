/** [lld]
 * Resolve constructor-wide calls on the projected arbitrary tuple. If no uniform supplier exists, report BOUND01 at the application before demanding a body.
 * Owns: Bind selected keys and project the owner and actuals of nested applications
 * Excludes: Source selection
 * A static requirement's subject selects the supplier. The resulting
 * static method has no applied owner, receiver argument or construction.
 * Project the actual supplier once. Return its InstanceKey, interface SlotTarget or the selected
 * primitive witness. Carry the exact numeric domain and overflow policy when applicable. Never
 * reconstruct the primitive from the name of a requirement.
 * Check the ordinary closed application first. When it satisfies its bounds, keep it
 * unchanged, even inside a narrower observation. Otherwise use the union of live members
 * from the direct positions of each inferred argument, and recheck bounds, signature,
 * operands, receiver, access, result and origin. A diagnostic or exhausted budget stops both.
 * Apply this rule equally to functions, methods and constructors. A read can use an arm view.
 * A replaceable input needs the exact storage type. A result must fit the surrounding type by
 * the ordinary conversion rules. Never widen through an invariant constructor. On a mismatch
 * diagnose the use and relate the enclosing application. Do not demand a body for a failed fit.
 */

import type { Call } from "../../core/operations/call.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Quotes } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import type { RequirementTarget } from "../../core/operations/call.js";
import type { Projection, ProjectedWitness } from "../../instances/witnesses.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32, type ImplicitlyCopyable } from "../../platform/core.js";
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

// [lld] A selected call closes in one enclosing specialization and quotation environment.
export class CallProjection implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly changed: boolean;
    readonly widen: TypeId | null;
    constructor(key: InstanceKey, changed: boolean, widen: TypeId | null) {
        design();
    }
}
export class ObservedCall {
    constructor(bindings: Bindings, rows: BodyRows, call: Call, node: NodeId, enclosing: Span) {
        design();
    }
    project(headers: mut<Headers>, ordinary: InstanceKey, reports: mut<Reports>): CallProjection | null {
        design();
    }
}

export class NestedCalls {
    constructor(context: Specialization, enclosing: Quotes | null, site: Span) {
        design();
    }

    project(headers: mut<Headers>, key: InstanceKey, reports: mut<Reports>): InstanceKey | null {
        design();
    }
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
