/** [lld]
 * Owns: record literals, and the choice of a member of an expected union
 * Excludes: the identity of a record
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";
import type { Stack } from "./stack.js";
import { Contest, Gathered } from "./tasks.js";

export class RecordSite {
    constructor() {
        design();
    }

    visit(
        this: mut<RecordSite>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        stack: mut<Stack>,
        task: Contest,
        reports: mut<Reports>,
    ): void {
        design();
    }

    learn(
        this: mut<RecordSite>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        stack: mut<Stack>,
        task: Contest,
        reports: mut<Reports>,
    ): void {
        design();
    }

    judge(
        this: mut<RecordSite>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        stack: mut<Stack>,
        task: Contest,
        reports: mut<Reports>,
    ): void {
        design();
    }
}

export function gathered(
    context: mut<Context>,
    rows: mut<TypedRows>,
    task: Gathered,
    values: IdList<TypedExpression>,
    reports: mut<Reports>,
): ExpressionId {
    design();
}
