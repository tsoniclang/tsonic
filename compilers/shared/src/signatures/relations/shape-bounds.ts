// Whether the types that stand for type parameters have the shapes of their bounds.
import { issueBOUND01 } from "../../diagnostics/codes.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { kindWildcard } from "../../types/domains/domains.js";
import { Filled } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import { Application, type ConstructorUse } from "../inputs/kinds.js";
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

// The applications that are written in declarations and in bodies. False if the work is refused or no finding is taken any more.
export function checkShapes(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    for (let index: uint32 = 0; index < rowCount(applications); index += 1) {
        const application = rowAt(applications, index);
        if (!is<Application>(application)) {
            continue;
        }
        const owner = application.owner;
        const target = application.target;
        const parameters = typeParameters(syntax, syntax.definition(owner.position));
        const count = application.last(syntax);
        if (!reports.admitWork(chargeConformance, count, syntax.span(target))) {
            return false;
        }
        const actuals = headers.actuals(syntax, application, reports);
        if (reports.stopped()) {
            return false;
        }
        if (parameters === null || actuals === null) {
            continue;
        }
        const scope = headers.editTypes().environment(owner, actuals, null);
        for (let slot = application.first(); slot < count; slot += 1) {
            const site = syntax.span(application.site(syntax, slot));
            if (headers.types().kind(actuals.at(slot)).same(kindWildcard)) {
                continue;
            }
            const filled = Filled.at(headers.types(), scope, null, slot);
            if (meetsShape(bindings, headers, filled, site, reports)) {
                continue;
            }
            if (
                reports.stopped() ||
                !reports.report(Finding.plain(issueBOUND01, site, syntax.span(syntax.child(parameters, slot))))
            ) {
                return false;
            }
        }
    }
    return true;
}
