/** [lld]
 * Owns: Assemble a call from its written prefix, structural evidence and numeric defaults
 * Refresh all patterns with direct evidence before the first round of claim
 * projection and again when new answers make another round possible.
 * Project results again when literal defaults or arrow results have determined an operand.
 * Excludes: Enumerating candidates
 */

import { design } from "../../design.js";
import type { ScalarTrial } from "../context/trials.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeList } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { type Brackets } from "../collections/brackets.js";
import { ArrowSite } from "../closures/captures.js";
import { PartialCall } from "../inputs/callee.js";
import { DeclaredCall, type Invocation } from "./calls.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";
import { WrittenNumber } from "../values/literals.js";
import type { Overloads } from "../inference/overloads.js";

export class ArrayOperand implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class Solution {
    readonly invocation: Invocation;

    constructor(invocation: Invocation, target: PartialCall | Overloads) {
        design();
    }

    collect(
        this: mut<Solution>,
        context: mut<Context>,
        rows: TypedRows,
        results: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    specialize(this: mut<Solution>, context: Context, rows: mut<TypedRows>, choice: ScalarTrial): void {
        design();
    }

    restore(this: mut<Solution>): void {
        design();
    }

    arrow(position: uint32): ArrowSite | null {
        design();
    }

    value(position: uint32): ExpressionId | null {
        design();
    }

    number(position: uint32): WrittenNumber | null {
        design();
    }

    listed(position: uint32): ArrayOperand | null {
        design();
    }

    array(operand: ArrayOperand): borrow<Brackets, this> {
        design();
    }

    offer(
        context: mut<Context>,
        rows: mut<TypedRows>,
        candidate: PartialCall | DeclaredCall,
        offered: mut<TypeList>,
        reports: mut<Reports>,
    ): DeclaredCall | null {
        design();
    }

    settle(
        context: mut<Context>,
        rows: mut<TypedRows>,
        candidate: PartialCall | DeclaredCall,
        reports: mut<Reports>,
    ): DeclaredCall | null {
        design();
    }

    arrayCount(): uint32 {
        design();
    }

    placeOf(array: uint32): uint32 {
        design();
    }

    typed(node: NodeId): ExpressionId | null {
        design();
    }

    solve(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: DeclaredCall,
        made: IdList<TypedExpression>,
        reports: mut<Reports>,
    ): IdList<TypedExpression> | null {
        design();
    }
}
