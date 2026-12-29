/** [lld]
 * Owns: the `return` expressions that a place does not take
 * Excludes: the finding
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type TypedExpression } from "../rows/expressions.js";

export function returnPlaces(
    context: mut<Context>,
    rows: TypedRows,
    value: TypedExpression,
    expected: TypeId,
    reports: mut<Reports>,
): List<Span> {
    design();
}
