/** [lld]
 * Owns: Types and capabilities at the storage calls and the choice of the clone
 * Excludes: Whether a slot is occupied
 */

import { design } from "../../design.js";
import { type OrderChoice } from "../../types/builtins/orders.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Primitive } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type BuiltIn } from "../../types/builtins/operations.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import { type Offer } from "../rows/offers.js";

export class ResourceMember implements ImplicitlyCopyable {
    readonly offer: Offer;
    readonly receiver: ExpressionId;

    constructor(offer: Offer, receiver: ExpressionId) {
        design();
    }
}

export function property(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    member: ResourceMember,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

class Expected implements ImplicitlyCopyable {
    constructor(first: Destination | null, second: Destination | null, third: Destination | null) {
        design();
    }

    at(position: uint32): Destination | null {
        design();
    }
}

class Work implements ImplicitlyCopyable {
    readonly operation: BuiltIn;
    readonly inputs: Expected;

    constructor(operation: BuiltIn, inputs: Expected) {
        design();
    }
}

export function argumentAt(
    context: mut<Context>,
    argument: NodeId,
    head: NodeId,
    reports: mut<Reports>,
): TypeId | null {
    design();
}

export class ResourceUse implements ImplicitlyCopyable {
    private constructor(
        work: Work,
        type: TypeId,
        result: TypeId,
        receiver: ExpressionId | null,
        staticOrders: OrderChoice | null,
    ) {
        design();
    }

    static carrier(context: mut<Context>, primitive: Primitive, element: TypeId): ResourceUse {
        design();
    }

    static word(
        operation: BuiltIn,
        type: TypeId,
        element: TypeId,
        result: TypeId,
        choice: OrderChoice | null,
    ): ResourceUse {
        design();
    }

    static replacing(type: TypeId): ResourceUse {
        design();
    }

    static member(
        context: mut<Context>,
        rows: TypedRows,
        target: ResourceMember,
        reports: mut<Reports>,
    ): ResourceUse | null {
        design();
    }

    expected(position: uint32): Destination {
        design();
    }

    changesReceiver(): boolean {
        design();
    }

    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}
