import { is, move, type mut, type uint32 } from "../platform/core.js";
import { contractInterface } from "../syntax/declaration-roles.js";
import { Contract as Aggregate, Routine, Field } from "../syntax/declaration.js";
import { headOf } from "../names/inputs.js";
import { typeSource } from "../names/symbol.js";
import { explicitCopy, grantsTransfer, implicitCopy, type CopyRequirement, supportsCopy } from "../types/relations.js";
import { issueBIND01, issueCAP01, issueCAP02, issueCAP03, issueSIG04 } from "../diagnostics/codes.js";
import type { Bindings } from "../names/scopes.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import type { Annotations } from "./type-syntax.js";

export class Claim {
    readonly owner: uint32;
    readonly name: NodeId;
    readonly requirement: CopyRequirement;

    constructor(owner: uint32, name: NodeId, requirement: CopyRequirement) {
        this.owner = owner;
        this.name = name;
        this.requirement = requirement;
    }
}

export function declareCapabilities(syntax: Syntax, bindings: Bindings, types: mut<Types>, reports: mut<Reports>): List<Claim> | null {
    let first = new PairIndex();
    let claims = createList<Claim>();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        const owner = bindings.declarationAt(index);
        const definition = bindings.definition(owner);
        const declaration = syntax.production(definition);
        if (!is<Aggregate>(declaration) || declaration.header.implementations === null) continue;
        const list = declaration.header.implementations.of(definition);
        let claim: Claim | null = null;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const claimSite = syntax.child(list, slot);
            const name = headOf(syntax, claimSite);
            const role = bindings.coreType(name);
            const requirement = role === null ? null : role.transferRequirement();
            if (role === null || requirement === null) {
                const source = bindings.sourceType(name);
                const target = source === null ? null : syntax.production(typeSource(source).site);
                if (role === null && (target === null || (is<Aggregate>(target) && target.role.same(contractInterface)))) continue;
                const origin = source === null ? null : syntax.span(typeSource(source).site);
                if (!reports.report(Finding.plain(issueCAP01, syntax.span(name), origin))) return null;
                continue;
            }
            if (name.position !== claimSite.position) {
                if (!reports.report(Finding.difference(issueSIG04, syntax.span(name), null, "TypeConstructor", "Type"))) return null;
                continue;
            }
            const previous = first.insert(index, role.id.position, slot);
            if (previous !== null) {
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(syntax.child(list, previous))))) return null;
                continue;
            }
            if (requirement.moveOnly()) continue;
            let decorator = declaration.header.decorator === null ? null : declaration.header.decorator.of(definition);
            for (let member = index + 1; decorator === null && member < bindings.count()
                && syntax.belongsTo(member, index); member += 1) {
                const site = syntax.definition(member);
                const method = syntax.production(site);
                if (is<Routine>(method) && method.modifiers.decorator !== null) decorator = method.modifiers.decorator.of(site);
            }
            if (decorator !== null) {
                if (!reports.report(Finding.plain(issueCAP02, syntax.span(name), syntax.span(decorator)))) return null;
                continue;
            }
            if (claim === null || !grantsTransfer(claim.requirement.grant, requirement)) {
                claim = new Claim(index, name, requirement.implicit() ? implicitCopy : explicitCopy);
            }
        }
        if (claim !== null) {
            types.bounds.declareTransfer(owner, null, claim.requirement.grant);
            appendRow(claims, move(claim));
        }
    }
    return move(claims);
}

export function checkCapabilities(bindings: Bindings, types: mut<Types>, annotations: Annotations,
    claims: List<Claim>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let index: uint32 = 0; index < rowCount(claims); index += 1) {
        const claim = rowAt(claims, index);
        for (let member = claim.owner + 1; member < bindings.count() && syntax.belongsTo(member, claim.owner); member += 1) {
            const field = syntax.definition(member);
            const data = syntax.production(field);
            if (!is<Field>(data)) continue;
            const type = annotations.get(field);
            if (type === null) continue;
            const site = syntax.span(data.annotation.of(field));
            const mode = annotations.loans.access(syntax, bindings, data.annotation.of(field));
            if (mode.mutable() || (mode.value() && !supportsCopy(types, type, claim.requirement, reports, site))) {
                if (reports.stopped() || !reports.report(Finding.plain(issueCAP03, site, syntax.span(claim.name)))) return false;
            }
        }
    }
    return true;
}
