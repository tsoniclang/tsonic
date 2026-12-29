import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { Filled } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import { Application, type ConstructorUse } from "../inputs/kinds.js";
export function meetsShape(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}
export function checkShapes(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    design();
}
