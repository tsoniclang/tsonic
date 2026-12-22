import { issueKIND03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { mut } from "../platform/core.js";
import { isStaticLiteral, staticLiteral } from "../signatures/static.js";
import type { NodeId } from "../syntax/node.js";
import type { TypeId } from "../types/type-rows.js";
import { type Context, unwritten } from "./context.js";

// The same literal can fit one declaration and be outside the domain of another.
export function writtenType(context: mut<Context>, site: NodeId, binder: NodeId, domain: TypeId | null,
    reports: mut<Reports>): TypeId | null {
    const written = context.headers.typeAt(site);
    if (written !== null) return written;
    const syntax = context.bindings.syntax();
    if (!isStaticLiteral(syntax, site)) return unwritten(site);
    const term = domain === null ? null : staticLiteral(syntax, context.headers.editTypes(), site, domain, reports);
    if (term === null && !reports.stopped()) reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
    return term;
}
