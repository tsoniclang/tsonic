import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypedRows } from "../rows/body.js";
import type { DeclaredCall } from "./calls.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { Candidate } from "../inference/overloads.js";
import type { Solution } from "./solutions.js";
export function note(
    context: mut<Context>,
    rows: TypedRows,
    inputs: Solution,
    calls: List<DeclaredCall>,
    selected: Candidate,
): void {
    design();
}
export function bound(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    mark: uint32,
    reports: mut<Reports>,
): void {
    design();
}
