/** [lld]
 * Owns: the members left for each case, missing and dead cases, facts of each body
 * Excludes: ways out of a body
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Clause, type Switch } from "../../syntax/nodes/statement.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Steps } from "../patterns/steps.js";
import { Branch, type Sequence, type StatementId } from "../rows/statements.js";

export class Cases {
    private constructor(context: Context, value: NodeId, subject: ExpressionId, keeping: owned<Steps | null>) {
        design();
    }

    static open(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: Switch,
        reports: mut<Reports>,
    ): Cases | null {
        design();
    }

    enter(
        this: mut<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: Clause,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }

    leave(
        this: mut<Cases>,
        context: mut<Context>,
        node: NodeId,
        test: ExpressionId | null,
        body: StatementId | null,
        reports: mut<Reports>,
    ): void {
        design();
    }

    close(
        this: mut<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        reports: mut<Reports>,
    ): Branch | Sequence | null {
        design();
    }
}
