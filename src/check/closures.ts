import type { Bindings } from "../binding/scopes.js";
import type { MoveOperation } from "../model/core.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { ParameterList, type Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import { ArrowInput, Closure, MoveClosure, MoveTarget } from "./operations.js";

export function formClosure(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    site: NodeId, expected: TypeId | null, moving: boolean, reports: mut<Reports>): Closure | null {
    const signature = arrowSignature(syntax, bindings, headers, site, expected, reports);
    return signature === null ? null : closureAction(syntax, builder, headers.types(), site, signature, moving);
}

function arrowSignature(syntax: Syntax, bindings: Bindings, headers: Headers, site: NodeId, expected: TypeId | null,
    reports: mut<Reports>): TypeId | null {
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
    const contract = context !== null && annotation === null ? types.resultBinding(context)
        : headers.arrowOrigins(bindings, site, inputs, result, reports);
    return contract === null ? null : types.callable(inputs, result, contract);
}

export function closureAction(syntax: Syntax, builder: mut<BodyBuilder>, types: Types, site: NodeId, type: TypeId, moving: boolean): Closure {
    const count = syntax.parameterCount(site);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const parameter = syntax.parameter(site, slot);
        const input = types.parameterType(type, slot);
        const access = types.parameterAccess(type, slot);
        builder.decide(parameter, new ArrowInput("ArrowParameter", input, parameter, slot, access));
        builder.decide(syntax.child(parameter, 0), new ArrowInput("ArrowParameterName", input, parameter, slot, access));
    }
    return new Closure(type, moving);
}

export class PendingArrow {
    readonly kind: "Arrow" = "Arrow";
    readonly site: NodeId;
    private readonly bindings: Bindings;
    private readonly headers: Headers;
    readonly movement: MoveOperation | null;

    constructor(site: NodeId, bindings: Bindings, headers: Headers, movement: MoveOperation | null) {
        this.movement = movement;
        this.site = site;
        this.bindings = bindings;
        this.headers = headers;
    }

    accepts(syntax: Syntax, types: Types, expected: TypeId, reports: mut<Reports>): boolean {
        const count = syntax.parameterCount(this.site);
        if (types.kind(expected) !== "Callable" || types.parameterCount(expected) !== count) return false;
        if (!reports.admitWork("candidate", count + 1, syntax.span(this.site))) return false;
        const findings = reports.beginTrial();
        const formed = arrowSignature(syntax, this.bindings, this.headers, this.site, expected, reports);
        const clean = reports.discardTrial(findings);
        return !reports.stopped() && clean && formed?.index() === expected.index();
    }

    commit(syntax: Syntax, builder: mut<BodyBuilder>, types: Types, node: NodeId, type: TypeId): void {
        let leaf = builder.groups(syntax, node, type);
        if (this.movement !== null) {
            const target = new MoveTarget(type, this.movement);
            builder.decide(builder.groups(syntax, syntax.child(leaf, 0), type), target);
            builder.decide(leaf, new MoveClosure(target));
            leaf = builder.groups(syntax, syntax.argument(leaf, 0), type);
        }
        if (leaf.index() !== this.site.index()) throw new Error("Crossed arrow literal");
        builder.decide(this.site, closureAction(syntax, builder, types, this.site, type, this.movement !== null));
    }
}

export function contextualArrow(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId,
    headers: Headers): PendingArrow | null {
    let site = syntax.ungroup(node);
    let movement: MoveOperation | null = null;
    if (syntax.kind(site) === "Call" && syntax.typeArguments(site) === null && syntax.argumentCount(site) === 1) {
        const operation = bindings.callTarget(owner, site);
        if (operation === "Absence" || operation?.kind !== "MoveOperation") return null;
        movement = operation;
        site = syntax.ungroup(syntax.argument(site, 0));
    }
    if (syntax.kind(site) !== "Arrow") return null;
    if (syntax.arrowResult(site) === null) return new PendingArrow(site, bindings, headers, movement);
    for (let slot: uint32 = 0; slot < syntax.parameterCount(site); slot += 1) {
        if (syntax.localType(syntax.parameter(site, slot)) === null) return new PendingArrow(site, bindings, headers, movement);
    }
    return null;
}
