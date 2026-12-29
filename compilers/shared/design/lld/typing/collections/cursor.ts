/** [lld]
 * Responsibility: Select the unique iterate and next pair and check the item type and its origins.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import type { ExpressionId } from "../rows/expressions.js";
import { CursorCalls } from "../rows/statements.js";

export function cursorOf(
    context: mut<Context>,
    rows: mut<TypedRows>,
    source: ExpressionId,
    reports: mut<Reports>,
): CursorCalls | null {
    design();
}
