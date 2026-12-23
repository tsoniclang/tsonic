// Whether the types that stand for type parameters have the shapes of their bounds.
import { IdList } from "../base/id-list.js";
import { issueBOUND01 } from "../diagnostics/codes.js";
import { chargeConformance } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { typeParameters } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { kindWildcard } from "../types/domains.js";
import type { Environment } from "../types/environments.js";
import type { TypeRow } from "../types/type-rows.js";
import type { Headers } from "./completed.js";
import type { Application } from "./kinds.js";
import { membersHaveShape, prepareShape } from "./shapes.js";

// The position of a type that stands for a parameter of one declaration. `enclosing` has the types for the class around it.
export class Filled implements ImplicitlyCopyable {
    readonly scope: Environment;
    readonly enclosing: Environment | null;
    readonly slot: uint32;

    constructor(scope: Environment, enclosing: Environment | null, slot: uint32) {
        this.scope = scope;
        this.enclosing = enclosing;
        this.slot = slot;
    }
}

// Whether the type at this position has the shape that its parameter asks for. Also false if the work is refused.
export function meetsShape(bindings: Bindings, headers: mut<Headers>, filled: Filled, site: Span, reports: mut<Reports>): boolean {
    const bound = headers.types().bounds.shape(filled.scope.owner, filled.slot);
    if (bound === null) return true;
    const enclosing = filled.enclosing;
    const outer = enclosing === null ? bound : headers.project(enclosing, bound, reports, site);
    const shape = outer === null ? null : headers.project(filled.scope, outer, reports, site);
    if (shape === null) return false;
    const actual = headers.types().argument(filled.scope.actuals, filled.slot);
    return prepareShape(bindings, headers, actual, site, reports) && membersHaveShape(bindings, headers, actual, shape);
}

// The applications that are written in declarations and in bodies. False if the work is refused or no finding is taken any more.
export function checkShapes(bindings: Bindings, headers: mut<Headers>, applications: List<Application>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let index: uint32 = 0; index < rowCount(applications); index += 1) {
        const application = rowAt(applications, index);
        const owner = application.owner;
        const target = application.target;
        const parameters = typeParameters(syntax, syntax.definition(owner.position));
        const count: uint32 = parameters === null ? 0 : syntax.childCount(parameters);
        if (!reports.admitWork(chargeConformance, count, syntax.span(target))) return false;
        let actuals = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const actual = headers.typeAt(syntax.child(target, slot + 1));
            if (actual === null) break;
            actuals.append(actual);
        }
        if (parameters === null || actuals.count() !== count) continue;
        const scope = headers.editTypes().environment(owner, actuals, null);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const site = syntax.span(syntax.child(target, slot + 1));
            if (headers.types().kind(actuals.at(slot)).same(kindWildcard)
                || meetsShape(bindings, headers, new Filled(scope, null, slot), site, reports)) continue;
            if (reports.stopped()
                || !reports.report(Finding.plain(issueBOUND01, site, syntax.span(syntax.child(parameters, slot))))) return false;
        }
    }
    return true;
}
