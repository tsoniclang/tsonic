import { grantsTransfer } from "../model/core.js";
import type { Bindings } from "../binding/scopes.js";
import type { NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { supportsCopy } from "../types/relations.js";
import type { Annotations, SignatureFormation } from "./annotations.js";

class Claim {
    readonly owner: uint32;
    readonly name: NodeId;
    readonly requirement: "Copyable" | "ImplicitlyCopyable";

    constructor(owner: uint32, name: NodeId, requirement: "Copyable" | "ImplicitlyCopyable") {
        this.owner = owner;
        this.name = name;
        this.requirement = requirement;
    }
}

export function checkCapabilities(syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
    reports: mut<Reports>): boolean {
    const first = new PairIndex();
    const claims = new List<Claim>();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        const owner = bindings.declarationAt(index);
        const definition = bindings.definition(owner);
        const list = syntax.implementations(definition);
        if (list === null) continue;
        let claim: Claim | null = null;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const claimSite = syntax.child(list, slot);
            const name = syntax.constraintHead(claimSite);
            const role = bindings.typeBinding(name);
            if (role === null || (role.kind === "Source" && syntax.kind(role.site) === "Interface")) continue;
            if (role.kind !== "Capability") {
                const origin = role.kind === "Source" ? syntax.span(role.site) : null;
                if (!reports.report(Finding.capability("CAP01", syntax.span(name), origin))) return false;
                continue;
            }
            if (name.index() !== claimSite.index()) {
                if (!reports.report(Finding.notConstructor(syntax.span(name), null))) return false;
                continue;
            }
            const previous = first.insert(index, role.position, slot);
            if (previous !== null) {
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(syntax.child(list, previous))))) return false;
                continue;
            }
            if (role.name === "Movable") continue;
            const decorator = syntax.decorator(definition);
            if (decorator !== null) {
                if (!reports.report(Finding.capability("CAP02", syntax.span(name), syntax.span(decorator)))) return false;
                continue;
            }
            if (claim === null || !grantsTransfer(claim.requirement, role.name)) claim = new Claim(index, name, role.name);
        }
        if (claim !== null) {
            types.declareTransfer(owner, null, claim.requirement);
            claims.append(claim);
        }
    }
    for (let index: uint32 = 0; index < claims.count(); index += 1) {
        const claim = claims.at(index);
        for (let member = claim.owner + 1; member < bindings.count() && syntax.containingDeclaration(member) === claim.owner; member += 1) {
            const field = syntax.definition(member);
            if (syntax.kind(field) !== "Field") continue;
            const type = annotations.get(field);
            if (type === null) continue;
            const site = syntax.span(syntax.fieldType(field));
            if (!supportsCopy(types, type, claim.requirement, reports, site)) {
                if (reports.stopped() || !reports.report(Finding.capability("CAP03", site, syntax.span(claim.name)))) return false;
            }
        }
    }
    return true;
}

export function checkApplications(syntax: Syntax, types: Types, formation: mut<SignatureFormation>, reports: mut<Reports>): boolean {
    const kinds = formation.kinds;
    for (let index: uint32 = 0; index < kinds.applications.count(); index += 1) {
        const application = kinds.applications.at(index);
        const target = application.target;
        const parameters = syntax.typeParameters(syntax.definition(application.owner.index()));
        if (parameters === null) throw new Error("Missing constrained binder");
        if (!reports.admitWork("conformance", syntax.childCount(parameters), syntax.span(target))) return false;
        for (let slot: uint32 = 0; slot < syntax.childCount(parameters); slot += 1) {
            const required = types.transferBound(application.owner, slot);
            if (required === null) continue;
            const site = syntax.child(target, slot + 1);
            const actual = formation.annotations.get(site);
            if (actual === null || types.kind(actual) === "Wildcard") continue;
            if (types.kind(actual) === "Variable") {
                formation.substitutions.value(types, actual, "SIG01", reports, syntax.span(site));
            }
            if (types.kind(actual) !== "Void" && (required === "Movable"
                || supportsCopy(types, actual, required, reports, syntax.span(site)))) continue;
            const binder = syntax.child(parameters, slot);
            if (reports.stopped() || !reports.report(Finding.member("BOUND01", syntax.span(site), syntax.span(binder)))) return false;
        }
    }
    return true;
}
