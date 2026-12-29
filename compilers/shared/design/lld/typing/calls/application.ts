/** [lld]
 * Owns: Complete inference and apply the chosen call or intrinsic to the evaluated inputs, including their grants
 * Excludes: Candidate lookup and ranking rules
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { TypedRows } from "../rows/body.js";
import { Solution } from "./solutions.js";
import { DeclaredCall, Invocation, type Selection } from "./calls.js";
import { type Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";

export class Solving {
    readonly apply: Apply;
    readonly solution: Solution;
    readonly call: DeclaredCall;

    constructor(apply: Apply, solution: owned<Solution>, call: DeclaredCall) {
        design();
    }

    finish(
        context: mut<Context>,
        rows: mut<TypedRows>,
        made: IdList<TypedExpression>,
        reports: mut<Reports>,
    ): ExpressionId {
        design();
    }
}

export class Apply implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly target: Selection;

    constructor(invocation: Invocation, target: Selection) {
        design();
    }

    begin(results: mut<IdList<TypedExpression>>): uint32 {
        design();
    }

    /** [lld]
     * For a successfully typed resource operation, mark only the resulting
     * expression when this invocation has explicit acknowledgement.
     * Its receiver and arguments keep their own independent facts.
     */
    finish(
        context: mut<Context>,
        rows: mut<TypedRows>,
        results: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId {
        design();
    }

    open(): boolean {
        design();
    }

    solving(
        context: mut<Context>,
        rows: mut<TypedRows>,
        results: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): Solving | null {
        design();
    }

    direct(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: DeclaredCall,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId {
        design();
    }
}
