import { legacyArgument, legacyArgumentCount, legacyArrowResult, legacyKind, legacyLocalType,
    legacyParameter, legacyParameterCount, legacyTypeArguments, legacyUngroup, formArrow, formCall } from "../syntax/legacy.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { issueARROW01 } from "../diagnostics/codes.js";
import { kindCallable, kindUnion } from "../model/type-kinds.js";
import { actArrowParameter, actArrowParameterName } from "./action-kinds.js";
import type { Bindings } from "../binding/scopes.js";
import type { CoreDeclaration } from "../model/core.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { ParameterList } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./action-columns.js";
import { MoveTarget } from "./storage-actions.js";

export function formClosure(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    site: NodeId, expected: TypeId | null, moving: boolean, reports: mut<Reports>): Action | null {
    const union = expected !== null && headers.types().kind(expected).same(kindUnion) && needsContext(syntax, site);
    const signature = expected !== null && union ? selectContext(syntax, bindings, headers, site, expected, reports)
        : arrowSignature(syntax, bindings, headers, site, expected, reports);
    if (union && signature === null && !reports.stopped()) reports.report(Finding.plain(issueARROW01, syntax.span(site), null));
    return signature === null ? null : closureAction(syntax, builder, headers.types(), site, signature, moving);
}

function needsContext(syntax: Syntax, site: NodeId): boolean {
    if (legacyArrowResult(syntax, site) === null) return true;
    for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, site); slot += 1) {
        if (legacyLocalType(syntax, legacyParameter(syntax, site, slot)) === null) return true;
    }
    return false;
}

function trialSignature(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, site: NodeId, arm: TypeId,
    reports: mut<Reports>): TypeId | null {
    if (!reports.admitWork(chargeCandidate, legacyParameterCount(syntax, site) + 1, syntax.span(site))) return null;
    const findings = reports.beginTrial();
    const formed = arrowSignature(syntax, bindings, headers, site, arm, reports);
    const clean = reports.discardTrial(findings);
    return !reports.stopped() && clean ? formed : null;
}

function selectContext(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, site: NodeId, expected: TypeId,
    reports: mut<Reports>): TypeId | null {
    const union = headers.types().kind(expected).same(kindUnion);
    const count: uint32 = union ? headers.types().alternativeCount(expected) : 1;
    const parameters = legacyParameterCount(syntax, site);
    const span = syntax.span(site);
    if (union && !reports.admitWork(chargeCandidate, count, span)) return null;
    let context: TypeId | null = null;
    for (let index: uint32 = 0; index < count; index += 1) {
        const types = headers.types();
        const arm = union ? types.alternative(expected, index) : expected;
        if (!types.kind(arm).same(kindCallable) || types.parameterCount(arm) !== parameters) continue;
        const formed = trialSignature(syntax, bindings, headers, site, arm, reports);
        if (reports.stopped()) return null;
        if ((formed === null || formed.position !== arm.position)) continue;
        if (context !== null) return null;
        context = arm;
    }
    return context;
}

function arrowSignature(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, site: NodeId, expected: TypeId | null,
    reports: mut<Reports>): TypeId | null {
    const count = legacyParameterCount(syntax, site);
    const context = expected !== null && headers.types().kind(expected).same(kindCallable)
        && headers.types().parameterCount(expected) === count ? expected : null;
    let inputs = new ParameterList();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const parameter = legacyParameter(syntax, site, slot);
        if (legacyLocalType(syntax, parameter) !== null) {
            const type = headers.typeAt(parameter);
            if (type === null) return null;
            inputs.append(type, headers.parameterAccess(syntax, parameter));
        } else if (context !== null) {
            inputs.append(headers.types().parameterType(context, slot), headers.types().parameterAccess(context, slot));
        } else {
            reports.report(Finding.plain(issueARROW01, syntax.span(parameter), null));
            return null;
        }
    }
    const annotation = legacyArrowResult(syntax, site);
    if (annotation === null && context === null) {
        reports.report(Finding.plain(issueARROW01, syntax.span(site), null));
        return null;
    }
    const result = annotation !== null ? headers.typeAt(annotation) : context === null ? null : headers.types().resultType(context);
    if (result === null) return null;
    const contract = context !== null && annotation === null ? headers.types().resultBindingId(context)
        : headers.arrowOrigins(bindings, site, inputs, result, reports);
    return contract === null ? null : headers.editTypes().callable(inputs, result, contract);
}

export function closureAction(syntax: Syntax, builder: mut<BodyBuilder>, types: Types, site: NodeId, type: TypeId, moving: boolean): Action {
    const count = legacyParameterCount(syntax, site);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const parameter = legacyParameter(syntax, site, slot);
        const input = types.parameterType(type, slot);
        const access = types.parameterAccess(type, slot);
        const binding = builder.output.ops.addArrowInput(actArrowParameter, input, parameter, slot, access);
        builder.decide(parameter, binding);
        const name = builder.output.ops.addArrowInput(actArrowParameterName, input, parameter, slot, access);
        builder.decide(syntax.child(parameter, 0), name);
    }
    return builder.output.ops.addClosure(type, moving);
}

export class PendingArrow implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly movement: CoreDeclaration | null;

    constructor(site: NodeId, movement: CoreDeclaration | null) {
        this.movement = movement;
        this.site = site;
    }

    context(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, expected: TypeId, reports: mut<Reports>): TypeId | null {
        return selectContext(syntax, bindings, headers, this.site, expected, reports);
    }

    shape(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, arm: TypeId, reports: mut<Reports>): TypeId | null {
        return trialSignature(syntax, bindings, headers, this.site, arm, reports);
    }

    selected(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, formal: TypeId, reports: mut<Reports>): TypeId | null {
        return headers.types().kind(formal).same(kindCallable) ? formal : this.context(syntax, bindings, headers, formal, reports);
    }

    commit(syntax: Syntax, builder: mut<BodyBuilder>, types: Types, node: NodeId, type: TypeId): void {
        let leaf = builder.groups(syntax, node, type);
        if (this.movement !== null) {
            const target = new MoveTarget(type, this.movement);
            const site = builder.groups(syntax, syntax.child(leaf, 0), type);
            const operation = builder.output.ops.addMoveTarget(target);
            builder.decide(site, operation);
            const moved = builder.output.ops.addMoveClosure(target);
            builder.decide(leaf, moved);
            leaf = builder.groups(syntax, legacyArgument(syntax, leaf, 0), type);
        }
        if (leaf.position !== this.site.position) throw new Error("Crossed arrow literal");
        const closure = closureAction(syntax, builder, types, this.site, type, this.movement !== null);
        builder.decide(this.site, closure);
    }
}

export function contextualArrow(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId): PendingArrow | null {
    let site = legacyUngroup(syntax, node);
    let movement: CoreDeclaration | null = null;
    if (legacyKind(syntax, site).same(formCall) && legacyTypeArguments(syntax, site) === null && legacyArgumentCount(syntax, site) === 1) {
        const operation = bindings.coreValue(bindings.callTarget(owner, site));
        if (operation === null || !operation.isMoveOperation()) return null;
        movement = operation;
        site = legacyUngroup(syntax, legacyArgument(syntax, site, 0));
    }
    return legacyKind(syntax, site).same(formArrow) && needsContext(syntax, site)
        ? new PendingArrow(site, movement) : null;
}
