import { is, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { type LocalValue, type ConstantValue } from "../names/symbol.js";
import { legacyArrowResult, legacyKind, legacyLocalType, legacyParameter, legacyParameterCount,
    legacyTypeArguments, legacyUngroup, formArrow, formCall, formConst, formConstruct, formLet,
    formUninitializedLet } from "../syntax/legacy.js";
import { chargeDependency, chargeHeaders } from "../diagnostics/dimensions.js";
import { issueKIND03, issueLOCAL01 } from "../diagnostics/codes.js";
import { constantScalar } from "../types/value.js";
import { actBindLocal, actLocalCopy, actLocalRead, actModuleConstant, actStaticRead } from "./action-kinds.js";
import { scalarOwner } from "../evaluate/eligibility.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Headers } from "../signatures/headers.js";
import type { HeaderId } from "../signatures/inputs.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { LocalFlow } from "./locals.js";

// An absent result stops preparation. A completed lookup may still be invalid.
class InputTerm implements ImplicitlyCopyable {
    readonly type: TypeId | null;

    constructor(type: TypeId | null) { this.type = type; }
}

const invalidTerm = new InputTerm(null);

function moduleInput(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, owner: DeclarationId,
    site: NodeId, domain: TypeId, reports: mut<Reports>): InputTerm | null {
    if (headers.resolved(syntax, owner) && headers.declaredType(syntax, owner).position !== domain.position) return invalidTerm;
    const action = builder.action(syntax.definition(owner.position));
    if (action === null) {
        builder.preparation.need(syntax, owner, site, reports, null);
        return null;
    }
    if (!action.kind.same(actModuleConstant) || action.type.position !== domain.position) return invalidTerm;
    const value = constantScalar(builder.output.ops.constant.get(action).value);
    return value !== null && (value.kind.numeric() || value.booleanValue() !== null)
        ? new InputTerm(headers.editTypes().constant(value)) : invalidTerm;
}

export function prepareHeader(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    key: HeaderId, reports: mut<Reports>): boolean {
    while (true) {
        const input = headers.inputs.current(key);
        if (input === null) return headers.resume(bindings, key, reports);
        const site = input.site;
        if (!reports.admitWork(chargeDependency, 1, syntax.span(site))) return false;
        if (input.header !== null) {
            const target = headers.inputs.task(input.header);
            if (target.failed || !builder.preparation.requireTask(syntax, target, site, reports)) return false;
        } else {
            const targetInput = bindings.staticInput(site);
            if (targetInput === null) throw new Error("Missing static input");
            const domain = headers.inputDomain(targetInput);
            if (domain === null) return false;
            const owner = input.constant;
            if (owner === null) throw new Error("Missing constant prerequisite");
            const term = moduleInput(syntax, headers, builder, owner, site, domain, reports);
            if (term === null) return false;
            if (term.type === null) {
                reports.report(Finding.plain(issueKIND03,
                    syntax.span(site), targetInput.binder === null ? null : syntax.span(targetInput.binder)));
                return false;
            }
            headers.editFormation().annotations.assign(site, term.type);
        }
        headers.inputs.edit(key).next += 1;
    }
}

export function namedInput(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    site: NodeId, domain: TypeId, reports: mut<Reports>): InputTerm | null {
    const input = builder.inputSource(site);
    if (input === null) return new InputTerm(headers.typeAt(site));
    if (is<ConstantValue>(input)) return moduleInput(syntax, headers, builder, input.owner, site, domain, reports);
    if (!is<LocalValue>(input)) return invalidTerm;
    let local = input.site;
    while (true) {
        if (!reports.admitWork(chargeDependency, 1, syntax.span(site))) return null;
        const binding = builder.action(local);
        if (binding === null || !binding.kind.same(actBindLocal) || binding.type.position !== domain.position
            || !scalarOwner(syntax, headers.types(), builder.output.ops.local.get(binding), builder.output.instances, null)) return invalidTerm;
        const root = syntax.child(local, syntax.childCount(local) - 1);
        const action = builder.action(legacyUngroup(syntax, root));
        if (action !== null && action.kind.same(actStaticRead)) return new InputTerm(builder.output.ops.staticRead.get(action).variable);
        if (action !== null && (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy))) {
            local = builder.output.ops.local.get(action).local;
            continue;
        }
        const fact = locals.constants().operand(syntax, builder, headers, root, reports);
        if (fact === null) return null;
        return fact.value === null ? invalidTerm : new InputTerm(headers.editTypes().constant(fact.value));
    }
}

function formInput(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    root: NodeId, reports: mut<Reports>): boolean {
    const range = headers.formation().deferred(root);
    if (range === null) return true;
    if (!reports.admitWork(chargeHeaders, range.end - root.position, syntax.span(root))) return false;
    headers.editFormation().open(range);
    for (let slot: uint32 = 0; slot < range.count; slot += 1) {
        const input = headers.formation().input(range, slot);
        const targetInput = bindings.staticInput(input);
        if (targetInput === null) throw new Error("Missing declared input");
        const domain = headers.inputDomain(targetInput);
        if (domain === null) return false;
        const source = builder.inputSource(input);
        if (!builder.preparation.trial() && is<LocalValue>(source) && legacyKind(syntax, source.site).same(formConst)
            && !locals.writes.readableLocal(source.site, true)) {
            reports.report(Finding.plain(issueLOCAL01, syntax.span(input), syntax.span(syntax.child(source.site, 0))));
            return false;
        }
        const term = namedInput(syntax, headers, builder, locals, input, domain, reports);
        if (term === null) return false;
        if (term.type === null) {
            reports.report(Finding.plain(issueKIND03,
                syntax.span(input), targetInput.binder === null ? null : syntax.span(targetInput.binder)));
            return false;
        }
        headers.editFormation().annotations.assign(input, term.type);
    }
    return headers.resumeAnnotation(bindings, range, reports);
}

export function prepareInputs(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    node: NodeId, reports: mut<Reports>): boolean {
    if (!headers.formation().hasDeferred()) return true;
    const kind = legacyKind(syntax, node);
    if (kind.same(formArrow)) {
        for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, node); slot += 1) {
            if (!formInput(syntax, bindings, headers, builder, locals, legacyParameter(syntax, node, slot), reports)) return false;
        }
        const result = legacyArrowResult(syntax, node);
        return result === null || formInput(syntax, bindings, headers, builder, locals, result, reports);
    }
    if (kind.same(formLet) || kind.same(formConst) || kind.same(formUninitializedLet)) {
        const root = legacyLocalType(syntax, node);
        return root === null || formInput(syntax, bindings, headers, builder, locals, root, reports);
    }
    const list = kind.same(formConstruct) ? syntax.child(node, 0) : kind.same(formCall) ? legacyTypeArguments(syntax, node) : null;
    if (list === null) return true;
    for (let index: uint32 = kind.same(formConstruct) ? 1 : 0; index < syntax.childCount(list); index += 1) {
        if (!formInput(syntax, bindings, headers, builder, locals, syntax.child(list, index), reports)) return false;
    }
    return true;
}
