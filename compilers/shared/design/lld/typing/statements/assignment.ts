/** [lld]
 * Owns: Destination, compound operation and result check
 * An inferred binding copies an implicitly copyable projected place. A loan from a call stays a loan.
 * Excludes: Write order
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type AssignmentOperator } from "../../syntax/tokens/operation-roles.js";
import { type Assignment, Local as Binding, type Uninitialized } from "../../syntax/nodes/statement.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import {
    type Combine,
    Declaration,
    type Sequence,
    type Settling,
    Store,
    type Extend,
    type Update,
} from "../rows/statements.js";

export function declare(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Binding | Uninitialized,
    reports: mut<Reports>,
): Declaration | Sequence | null {
    design();
}

export class Destined implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly read: ExpressionId;
    readonly allowed: boolean;

    private constructor(target: NodeId, id: ExpressionId, read: ExpressionId, initial: boolean, allowed: boolean) {
        design();
    }

    static open(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: NodeId,
        role: AssignmentOperator,
        reports: mut<Reports>,
    ): Destined | null {
        design();
    }

    take(
        context: mut<Context>,
        rows: mut<TypedRows>,
        source: ExpressionId,
        written: NodeId,
        reports: mut<Reports>,
    ): Store | null {
        design();
    }
}

// [lld] The written assignment and its possible unsafe wrapper. Complete ordinary and conditional writes
// [lld] at this boundary. Record acknowledgement before expanding a user projection into its ordered stores.
export class WriteSite implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(source: NodeId, acknowledged: NodeId | null) {
        design();
    }

    check(
        context: mut<Context>,
        rows: mut<TypedRows>,
        data: Assignment | Settling,
        reports: mut<Reports>,
    ): Store | Settling | Update | Extend | Combine | Sequence | null {
        design();
    }
}

export function store(
    context: mut<Context>,
    rows: mut<TypedRows>,
    target: NodeId,
    source: ExpressionId,
    reports: mut<Reports>,
): Store | null {
    design();
}
