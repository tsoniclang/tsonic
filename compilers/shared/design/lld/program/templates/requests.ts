/** [lld]
 * Responsibility: Keep the selected operands in order, assign positions following the module declarations and
 *   associate each position with a private root
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { BodyOutput } from "../applications/translation.js";
import { OrderedPositions } from "../../base/order/order.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type InstanceId, type InstanceKey } from "../../core/storage/key.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId } from "../../typing/rows/expressions.js";
import type { Demand } from "../applications/demand.js";

export class Applied implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly site: Span;

    constructor(key: InstanceKey, site: Span) {
        design();
    }

    attach(before: uint32, reports: mut<Reports>): boolean {
        design();
    }
}

export function bodyAt(rows: TypedRows, position: uint32): borrow<TypedRows, rows> {
    design();
}

export class RequestPlace implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly row: ExpressionId;

    constructor(body: uint32, row: ExpressionId) {
        design();
    }
}

export function placeOf(rows: TypedRows, node: NodeId): RequestPlace {
    design();
}

export function formOf(rows: TypedRows, node: NodeId): TypeId {
    design();
}

export class Origin implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly body: uint32;
    readonly row: ExpressionId;

    constructor(owner: DeclarationId, body: uint32, row: ExpressionId) {
        design();
    }

    /** [lld] Reborrow the same output for operand formation and storage, also for a fragment reduced to a literal. */
    lower(
        headers: mut<Headers>,
        demand: mut<Demand>,
        outer: TypedRows,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }
}

export class Operand implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly root: InstanceId;
    readonly origin: Origin;

    constructor(site: NodeId, root: InstanceId, origin: Origin) {
        design();
    }
}

export class AppliedOperand implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly root: InstanceId;
    readonly application: Applied;

    /** [lld] The projected term for this input, absent for an ordinary text request. */
    readonly term: TypeId | null;
    constructor(site: NodeId, root: InstanceId, application: Applied, term: TypeId | null) {
        design();
    }
}

export class AppliedRequests {
    constructor(first: uint32) {
        design();
    }

    end(): uint32 {
        design();
    }
    at(position: uint32): AppliedOperand {
        design();
    }

    add(
        this: mut<AppliedRequests>,
        group: mut<Demand>,
        owner: Applied,
        node: NodeId,
        type: TypeId,
        term: TypeId | null,
    ): void {
        design();
    }
}

export class Texts {
    constructor() {
        design();
    }

    mark(this: mut<Texts>, group: Demand, place: NodeId, key: InstanceKey | null, text: boolean): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(number: uint32): uint32 {
        design();
    }
    has(position: uint32): boolean {
        design();
    }
}

export class WrittenRequest implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly end: uint32;
    readonly body: uint32;
    readonly row: ExpressionId;
    readonly type: TypeId;

    constructor(syntax: Syntax, rows: TypedRows, body: uint32, id: ExpressionId) {
        design();
    }
}

export function requestOrder(selected: List<WrittenRequest>): OrderedPositions {
    design();
}

export class Requests {
    constructor(first: uint32) {
        design();
    }

    end(): uint32 {
        design();
    }
    at(position: uint32): Operand {
        design();
    }

    caller(site: NodeId): NodeId | null {
        design();
    }

    computed(
        this: mut<Requests>,
        headers: Headers,
        group: mut<Demand>,
        owner: DeclarationId,
        outer: TypedRows,
        place: RequestPlace,
    ): void {
        design();
    }

    made(this: mut<Requests>, headers: Headers, group: mut<Demand>, owner: DeclarationId, outer: TypedRows): void {
        design();
    }

    collect(
        this: mut<Requests>,
        headers: Headers,
        group: mut<Demand>,
        owner: DeclarationId,
        rows: TypedRows,
        literals: boolean,
    ): void {
        design();
    }
}
