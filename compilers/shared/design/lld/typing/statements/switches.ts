/** [lld]
 * Owns: the members left for each case, missing and dead cases, facts of each body
 * Excludes: ways out of a body
 * Check coverage on the remaining alternatives of the observed subject. Read scalarChoices when the
 * remaining alternatives are all scalar. The declaration scope of another place stays unchanged.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Clause, type Switch } from "../../syntax/nodes/statement.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Steps } from "../patterns/steps.js";
import { type CaseKey, type SwitchChoice, type Sequence, type StatementId } from "../rows/statements.js";

export class Cases {
    private constructor(context: Context, value: NodeId, subject: ExpressionId, keeping: owned<Steps | null>) {
        design();
    }

    /** [lld]
     * Type the subject once. Keep the existing scoped local when the value
     * must be held. Preserve stable-place narrowing and its original access.
     */
    static open(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: Switch,
        reports: mut<Reports>,
    ): Cases | null {
        design();
    }

    /** [lld]
     * Collect each CaseKey as the label is checked, before entering its
     * shared body. Keep the failed-test facts for the next label and join
     * the matching paths. Return the ordered keys for leave. Record default separately, including after keys.
     */
    enter(
        this: mut<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: Clause,
        reports: mut<Reports>,
    ): List<CaseKey> {
        design();
    }

    /** [lld]
     * Attach the checked body once to this arm and restore the unmatched
     * facts. An invalid body prevents publication of the entire selection.
     */
    leave(
        this: mut<Cases>,
        context: mut<Context>,
        node: NodeId,
        keys: owned<List<CaseKey>>,
        body: StatementId | null,
        reports: mut<Reports>,
    ): void {
        design();
    }

    /** [lld]
     * Consume the arms, check coverage and close the held subject scope. Publish SwitchChoice,
     * wrapped by the existing scoped sequence only when the subject is held.
     * Never drop the last test merely because its success is exhaustive.
     */
    close(
        this: owned<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        reports: mut<Reports>,
    ): SwitchChoice | Sequence | null {
        design();
    }
}
