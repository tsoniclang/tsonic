/** [lld]
 * Own the order of immediate expression operands on sealed rows. Enumerate
 * a field group's source before its fields and the callee before receiver
 * and formal inputs. Preserve equal occurrences at separate positions.
 * Statement edges and on-continue destinations are never operands.
 */
import { design } from "../../design.js";
import type { List } from "../../platform/list.js";
import type { Child, ExpressionRow, StatementRow } from "./links.js";

/** [lld] Only direct child edges of one expression. Include a retained prefix before its result. */
export function expressionInputs(row: ExpressionRow): List<Child> {
    design();
}

/** [lld] Include selectors, pattern limits, keys, guards and traversal protocol inputs at their own statement. */
export function statementInputs(row: StatementRow): List<Child> {
    design();
}
