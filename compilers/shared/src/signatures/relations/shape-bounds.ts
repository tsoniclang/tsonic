// Whether the types that stand for type parameters have the shapes of their bounds.
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { Filled } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import { membersHaveShape, prepareShape } from "./shapes.js";

// Whether the type at this position has the shape that its parameter asks for. Also false if the work is refused.
export function meetsShape(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): boolean {
    const bound = headers.types().bounds.shape(filled.parameter.declaration, filled.parameter.position);
    if (bound === null) {
        return true;
    }
    const enclosing = filled.enclosing;
    const outer = enclosing === null ? bound : headers.project(enclosing, bound, reports, site);
    const scope = filled.scope;
    const shape = outer === null || scope === null ? outer : headers.project(scope, outer, reports, site);
    if (shape === null) {
        return false;
    }
    const actual = filled.actual;
    return prepareShape(bindings, headers, actual, site, reports) && membersHaveShape(bindings, headers, actual, shape);
}
