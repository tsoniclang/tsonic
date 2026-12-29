/** [lld]
 * Owns: Whether the end of a body can be avoided by an outcome of its open tests
 * Excludes: Values, facts of places
 */

import { design } from "../../design.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type StatementId } from "../rows/statements.js";

export function avoidable(context: Context, rows: TypedRows, root: StatementId): boolean {
    design();
}
