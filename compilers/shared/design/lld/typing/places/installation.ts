import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type StatementId } from "../rows/statements.js";
export function installations(
    context: Context,
    rows: mut<TypedRows>,
    root: StatementId,
    reports: mut<Reports>,
): boolean {
    design();
}
