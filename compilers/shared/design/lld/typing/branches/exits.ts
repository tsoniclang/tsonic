/** [lld]
 * Owns: The ways out of a statement with the narrowed types of places
 * Excludes: Which destination takes a way out
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Route } from "../../flow/routes.js";
import type { mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { LoopExit } from "../../syntax/tokens/leaves.js";
import type { Context } from "../context/context.js";
import { Break, Continue } from "../rows/statements.js";

export function go(context: mut<Context>, route: Route, site: Span, reports: mut<Reports>): void {
    design();
}

export function leave(context: mut<Context>, route: Route, site: Span, reports: mut<Reports>): void {
    design();
}

export function fail(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    design();
}

export function closeScope(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    design();
}

/** [lld] Route a checked loop exit or report LOOP01 when there is no loop. */
export function jump(context: mut<Context>, exit: LoopExit, site: Span, reports: mut<Reports>): Break | Continue {
    design();
}

export function step(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    design();
}

export function openHandler(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    design();
}

export function openFinalizer(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    design();
}

export function closeGuard(context: mut<Context>, finalizer: boolean, site: Span, reports: mut<Reports>): void {
    design();
}
