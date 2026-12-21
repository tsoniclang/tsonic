import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { ParameterList, type Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import { ArrowInput, EvaluationAction } from "./operations.js";

export function formClosure(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, owner: NodeId,
    site: NodeId, expected: TypeId | null, reports: mut<Reports>): EvaluationAction | null {
    if (syntax.kind(owner) === "ModuleConstant") {
        reports.report(Finding.constant("CONST03", syntax.span(owner), syntax.span(site), new List()));
        return null;
    }
    const types = headers.types();
    const count = syntax.parameterCount(site);
    const context = expected !== null && types.kind(expected) === "Callable"
        && types.parameterCount(expected) === count ? expected : null;
    const inputs = new ParameterList();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const parameter = syntax.parameter(site, slot);
        if (syntax.localType(parameter) !== null) {
            const type = headers.typeAt(parameter);
            if (type === null) return null;
            inputs.append(type, headers.parameterAccess(parameter));
        } else if (context !== null) {
            inputs.append(types.parameterType(context, slot), types.parameterAccess(context, slot));
        } else {
            reports.report(Finding.simple("ARROW01", syntax.span(parameter)));
            return null;
        }
    }
    const annotation = syntax.arrowResult(site);
    if (annotation === null && context === null) {
        reports.report(Finding.simple("ARROW01", syntax.span(site)));
        return null;
    }
    const result = annotation !== null ? headers.typeAt(annotation) : context === null ? null : types.resultType(context);
    if (result === null) return null;
    return closureAction(syntax, builder, types, site, types.callable(inputs, result));
}

export function closureAction(syntax: Syntax, builder: mut<BodyBuilder>, types: Types, site: NodeId, type: TypeId): EvaluationAction {
    const count = syntax.parameterCount(site);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const parameter = syntax.parameter(site, slot);
        const input = types.parameterType(type, slot);
        const access = types.parameterAccess(type, slot);
        builder.decide(parameter, new ArrowInput("ArrowParameter", input, parameter, slot, access));
        builder.decide(syntax.child(parameter, 0), new ArrowInput("ArrowParameterName", input, parameter, slot, access));
    }
    return new EvaluationAction("Closure", type);
}

export class PendingArrow {
    readonly kind: "Arrow" = "Arrow";
    readonly site: NodeId;
    private readonly headers: Headers;

    constructor(site: NodeId, headers: Headers) {
        this.site = site;
        this.headers = headers;
    }

    accepts(syntax: Syntax, types: Types, expected: TypeId, reports: mut<Reports>): boolean {
        const count = syntax.parameterCount(this.site);
        if (types.kind(expected) !== "Callable" || types.parameterCount(expected) !== count) return false;
        if (!reports.admitWork("candidate", count + 1, syntax.span(this.site))) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const parameter = syntax.parameter(this.site, slot);
            if (syntax.localType(parameter) === null) continue;
            if (this.headers.typeAt(parameter)?.index() !== types.parameterType(expected, slot).index()
                || this.headers.parameterAccess(parameter) !== types.parameterAccess(expected, slot)) return false;
        }
        const result = syntax.arrowResult(this.site);
        return result === null || this.headers.typeAt(result)?.index() === types.resultType(expected).index();
    }

    commit(syntax: Syntax, builder: mut<BodyBuilder>, types: Types, node: NodeId, type: TypeId): void {
        builder.decide(this.site, closureAction(syntax, builder, types, this.site, type));
        let group = node;
        while (group.index() !== this.site.index()) {
            builder.decide(group, new EvaluationAction("Group", type));
            group = syntax.child(group, 0);
        }
    }
}

export function contextualArrow(syntax: Syntax, node: NodeId): NodeId | null {
    const site = syntax.ungroup(node);
    if (syntax.kind(site) !== "Arrow") return null;
    if (syntax.arrowResult(site) === null) return site;
    for (let slot: uint32 = 0; slot < syntax.parameterCount(site); slot += 1) {
        if (syntax.localType(syntax.parameter(site, slot)) === null) return site;
    }
    return null;
}
