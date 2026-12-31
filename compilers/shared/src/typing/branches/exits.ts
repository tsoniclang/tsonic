import { issueLOOP01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Route, routeBreak, routeContinue, routeError } from "../../flow/routes.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { LoopExit } from "../../syntax/tokens/leaves.js";
import type { Context } from "../context/context.js";
import { Union } from "../context/narrowing.js";
import { Break, Continue } from "../rows/statements.js";

// A path branches off here.
export function go(context: mut<Context>, route: Route, site: Span, reports: mut<Reports>): void {
    let union = new Union(context.headers.editTypes(), reports, site);
    context.exits.go(route, context.flow.facts, union);
}

export function leave(context: mut<Context>, route: Route, site: Span, reports: mut<Reports>): void {
    let union = new Union(context.headers.editTypes(), reports, site);
    context.exits.leave(route, context.flow.facts, union);
}

// What the operation did to its inputs is seen where the error arrives.
export function fail(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    go(context, routeError, site, reports);
}

// The end of the scope is reached here, or not at all.
export function closeScope(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    let union = new Union(context.headers.editTypes(), reports, site);
    context.exits.closeScope(context.flow.facts, union);
}

export function jump(context: mut<Context>, exit: LoopExit, site: Span, reports: mut<Reports>): Break | Continue {
    const breaking = exit.breaking;
    const route = breaking ? routeBreak : routeContinue;
    if (context.exits.loopDepth() !== 0) {
        leave(context, route.past(exit.loops), site, reports);
    } else {
        reports.report(Finding.plain(issueLOOP01, site, null));
        context.exits.active = false;
    }
    if (breaking) {
        return new Break(exit.loops);
    }
    return new Continue(exit.loops);
}

export function step(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    let union = new Union(context.headers.editTypes(), reports, site);
    context.exits.step(context.flow.facts, union);
}

export function openHandler(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    let union = new Union(context.headers.editTypes(), reports, site);
    context.exits.handler(context.flow.facts, union);
}

export function openFinalizer(context: mut<Context>, site: Span, reports: mut<Reports>): void {
    let union = new Union(context.headers.editTypes(), reports, site);
    context.exits.finalizer(context.flow.facts, union);
    context.flow.watch();
}

export function closeGuard(context: mut<Context>, finalizer: boolean, site: Span, reports: mut<Reports>): void {
    const from: uint32 = finalizer ? context.flow.watched() : 0;
    let union = new Union(context.headers.editTypes(), reports, site);
    context.exits.closeGuard(context.flow.facts, union, context.flow.written, from);
    if (finalizer) {
        context.flow.unwatch();
    }
}
