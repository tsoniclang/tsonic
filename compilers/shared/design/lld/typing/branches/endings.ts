/** [lld]
 * Owns: Whether the end of a body can be avoided by an outcome of its open tests
 * Excludes: Values, facts of places
 */

import { design } from "../../design.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type StatementId } from "../rows/statements.js";

/** [lld]
 * Combine switch outcomes from the miss back to the first key. Each test
 * can leave before matching. Only its unmatched path reaches the next key.
 * Join the shared body once and exclude an impossible miss.
 */
export function avoidable(context: Context, rows: TypedRows, root: StatementId): boolean {
    design();
}
