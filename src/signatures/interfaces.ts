import { grantsTransfer } from "../model/core.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { TypeList, type Types } from "../types/formation.js";
import type { SignatureFormation } from "./annotations.js";

function matches(syntax: Syntax, types: mut<Types>, formation: mut<SignatureFormation>, required: DeclarationId,
    signature: TypeId, candidate: DeclarationId, reports: mut<Reports>): boolean {
    const method = syntax.definition(candidate.index());
    if (syntax.kind(method) !== "Method" || syntax.restricted(method)) return false;
    const requirement = syntax.definition(required.index());
    const arity = syntax.typeParameterCount(requirement);
    if (formation.kinds.shape(required) !== formation.kinds.shape(candidate)) return false;
    if (formation.annotations.receiverAccess(syntax, method) !== formation.annotations.receiverAccess(syntax, requirement)) return false;
    const actual = formation.annotations.get(method);
    if (actual === null) return false;
    if (arity === 0) return signature.index() === actual.index();
    const site = syntax.span(syntax.definitionName(method));
    if (!reports.admitWork("conformance", arity, site)) return false;
    const argumentsList = new TypeList();
    for (let slot: uint32 = 0; slot < arity; slot += 1) {
        const expected = types.transferBound(required, slot);
        const added = types.transferBound(candidate, slot);
        if (added !== null && !grantsTransfer(expected, added)) return false;
        argumentsList.append(types.parameter(candidate, slot));
    }
    const renamed = formation.substitutions.apply(types, required, signature, argumentsList, reports, site);
    return renamed !== null && renamed.index() === actual.index();
}

function checkClaim(syntax: Syntax, bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
    owner: DeclarationId, claim: NodeId, claims: mut<PairIndex>, implementations: mut<PairIndex>,
    reports: mut<Reports>): boolean {
    const head = syntax.constraintHead(claim);
    const role = bindings.typeBinding(head);
    if (role?.kind !== "Source" || syntax.kind(role.site) !== "Interface") return true;
    const declared = syntax.span(bindings.nameNode(role.owner));
    const site = syntax.span(claim);
    const arity = syntax.typeParameterCount(role.site);
    const count = syntax.kind(claim) === "TypeApplication" ? syntax.childCount(claim) - 1 : 0;
    if (count !== 0 && arity === 0) return reports.report(Finding.notConstructor(syntax.span(head), declared));
    if (count !== arity) return reports.report(Finding.arity(site, declared, arity, count));
    const argumentsList = formation.constraintArguments(syntax, bindings, types, claim, reports);
    if (argumentsList === null) return !reports.stopped();
    const contract = formation.annotations.get(role.site);
    const receiver = formation.annotations.get(bindings.definition(owner));
    if (contract === null || receiver === null) throw new Error("Missing aggregate header");
    const application = formation.substitutions.implementation(types, contract, receiver, argumentsList, reports, site);
    if (application === null) return !reports.stopped();
    const previous = claims.insert(owner.index(), application.scope, claim.index());
    if (previous !== null) return reports.report(Finding.duplicate(site, syntax.span(new NodeId(previous))));
    for (let index = role.owner.index() + 1; index < bindings.count() && syntax.containingDeclaration(index) === role.owner.index(); index += 1) {
        if (!reports.admitWork("conformance", 1, site)) return false;
        const required = bindings.declarationAt(index);
        const name = bindings.nameNode(required);
        const expected = formation.annotations.get(bindings.definition(required));
        if (expected === null) continue;
        const candidate = bindings.member(owner, name, "Instance");
        if (candidate === null) {
            if (!reports.report(Finding.member("IMPL01", site, syntax.span(name)))) return false;
            continue;
        }
        const member = bindings.definition(candidate);
        if (syntax.kind(member) === "Method" && formation.annotations.get(member) === null) continue;
        const signature = formation.substitutions.requirement(types, application, expected, reports, site);
        if (signature === null) {
            if (reports.stopped()) return false;
            continue;
        }
        if (!matches(syntax, types, formation, required, signature, candidate, reports)) {
            if (reports.stopped() || !reports.report(Finding.member("IMPL02",
                syntax.span(bindings.nameNode(candidate)), syntax.span(name)))) return false;
            continue;
        }
        implementations.insert(head.index(), index, candidate.index());
    }
    return true;
}

export function checkInterfaces(syntax: Syntax, bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
    reports: mut<Reports>): PairIndex | null {
    const claims = new PairIndex();
    const implementations = new PairIndex();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        const owner = bindings.declarationAt(index);
        const list = syntax.implementations(bindings.definition(owner));
        if (list === null) continue;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const claim = syntax.child(list, slot);
            if (!checkClaim(syntax, bindings, types, formation, owner, claim, claims, implementations, reports)) return null;
        }
    }
    return implementations;
}
