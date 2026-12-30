/** [lld]
 * Keep the constructor itself as the supplying subject of a static call.
 * Owns: Select a required member or an interface conversion
 * Select a nominal claim for a class. For a type parameter prove the exact applied
 * interface under the evidence at the operand. Only one destination arm can fit.
 * Defer implementation selection until substitution gives a concrete class.
 * Excludes: Building a delivery table
 * Use the same proof projection for a claim, including a computed slot. Require all non-output
 * arguments first. out changes determination only. Never admit an argument by variance or infer a
 * missing operand from a result.
 */

import { design } from "../../design.js";
import type { SlotOperator } from "../../syntax/tokens/operators.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Requirement } from "../rows/targets.js";
import type { Grant } from "../places/transfers.js";

// [lld] A static subject has a type and no receiver value. Preserve the
// [lld] proving contract through overload selection in both forms. Only
// [lld] methods with the requested receiver convention are candidates.
export class Receiver implements ImplicitlyCopyable {
    readonly id: ExpressionId | null;
    readonly type: TypeId;
    readonly requirement: Requirement | null;

    constructor(id: ExpressionId | null, type: TypeId, requirement: Requirement | null) {
        design();
    }
}

export class BoundFamily implements ImplicitlyCopyable {
    constructor(id: ExpressionId | null, type: TypeId, first: uint32, width: uint32) {
        design();
    }

    count(): uint32 {
        design();
    }

    at(rows: List<Requirement>, index: uint32): Receiver {
        design();
    }
}

export class RequiredOperator implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly key: SlotOperator;

    constructor(node: NodeId, key: SlotOperator) {
        design();
    }
}

export function requiredMembers(
    context: mut<Context>,
    receiver: Receiver,
    name: NodeId | RequiredOperator,
    rows: mut<TypedRows>,
    reports: mut<Reports>,
): BoundFamily | null {
    design();
}

export function requiredHeader(context: Context, requirement: Requirement, header: CallableHeader): CallableHeader {
    design();
}

export function converts(
    context: mut<Context>,
    to: TypeId,
    from: Subject,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    design();
}

export function shown(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    design();
}

export function held(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    design();
}

export function silent(context: mut<Context>, to: TypeId, from: Subject, site: NodeId, reports: mut<Reports>): boolean {
    design();
}
