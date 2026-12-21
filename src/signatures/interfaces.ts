import { grantsTransfer } from "../model/core.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { ValueRequirements } from "../types/substitution.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { TypeList, type Types } from "../types/formation.js";
import type { SignatureFormation } from "./annotations.js";
import { acceptsRestrictions, type Contract, Contracts } from "./contracts.js";

class MethodPair {
    readonly required: DeclarationId;
    readonly candidate: DeclarationId;

    constructor(required: DeclarationId, candidate: DeclarationId) {
        this.required = required;
        this.candidate = candidate;
    }
}

export class Conformance {
    readonly contracts: Contracts;
    readonly implementations: PairIndex;
    readonly requirements: PairIndex;
    private pending: List<MethodPair>;

    constructor() {
        this.contracts = new Contracts();
        this.implementations = new PairIndex();
        this.requirements = new PairIndex();
        this.pending = createList<MethodPair>();
    }

    implement(this: mut<Conformance>, head: uint32, required: DeclarationId, candidate: DeclarationId, generic: boolean): void {
        this.implementations.insert(head, required.index(), candidate.index());
        if (generic) appendRow(this.pending, new MethodPair(required, candidate));
    }

    checkDomains(this: mut<Conformance>, syntax: Syntax, types: mut<Types>, values: ValueRequirements, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(this.pending); index += 1) {
            const pair = rowAt(this.pending, index);
            const definition = syntax.definition(pair.required.index());
            const count = syntax.typeParameterCount(definition);
            const site = syntax.span(syntax.definitionName(syntax.definition(pair.candidate.index())));
            if (!reports.admitWork("conformance", count, site)) return false;
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                if (values.get(pair.candidate, slot) === null || values.get(pair.required, slot) !== null
                    || types.transferBound(pair.required, slot) !== null || types.threadConstrained(pair.required, slot)
                    || this.contracts.forType(types.parameter(pair.required, slot)) !== null) continue;
                if (!reports.report(Finding.member("IMPL02", site, syntax.span(syntax.definitionName(definition))))) return false;
                break;
            }
        }
        this.pending = createList<MethodPair>();
        return true;
    }
}

function matches(syntax: Syntax, types: mut<Types>, formation: mut<SignatureFormation>, required: DeclarationId,
    signature: TypeId, candidate: DeclarationId, claims: Contracts, parent: Contract, reports: mut<Reports>): boolean {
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
        if (types.threadBound(candidate, slot, "Sendable") && !types.threadBound(required, slot, "Sendable")) return false;
        if (types.threadBound(candidate, slot, "Shareable") && !types.threadBound(required, slot, "Shareable")) return false;
        argumentsList.append(types.parameter(candidate, slot));
    }
    const rename = formation.substitutions.bind(types, required, argumentsList, reports, site);
    if (rename === null) return false;
    for (let slot: uint32 = 0; slot < arity; slot += 1) {
        if (!acceptsRestrictions(types, claims, formation.substitutions, types.parameter(required, slot),
            argumentsList.at(slot), parent.environment, rename, reports, site)) return false;
    }
    const renamed = formation.substitutions.project(types, rename, signature, reports, site);
    return renamed !== null && renamed.index() === actual.index();
}

export function checkMember(syntax: Syntax, bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
    contract: Contract, required: DeclarationId, results: mut<Conformance>, reports: mut<Reports>): boolean {
    const site = syntax.span(contract.site);
    const head = contract.head;
    const index = required.index();
    const owner = types.kind(contract.receiver) === "Nominal" ? types.nominalOwner(contract.receiver) : null;
    const answers = owner === null ? results.requirements : results.implementations;
    if (answers.lookup(head.index(), index) !== null) return true;
    if (!reports.admitWork("conformance", 1, site)) return false;
    const name = bindings.nameNode(required);
    const expected = formation.annotations.get(bindings.definition(required));
    if (expected === null) return true;
    const signature = formation.substitutions.project(types, contract.environment, expected, reports, site);
    if (signature === null) return !reports.stopped();
    if (owner === null) {
        results.requirements.insert(head.index(), index, signature.index());
        return true;
    }
    const candidate = bindings.member(owner, name, "Instance");
    if (candidate === null) return reports.report(Finding.member("IMPL01", site, syntax.span(name)));
    const member = bindings.definition(candidate);
    if (syntax.kind(member) === "Method" && formation.annotations.get(member) === null) return true;
    if (bindings.decorator(candidate)?.kind === "DropDecorator"
        || !matches(syntax, types, formation, required, signature, candidate, results.contracts, contract, reports)) {
        return !reports.stopped() && reports.report(Finding.member("IMPL02",
            syntax.span(bindings.nameNode(candidate)), syntax.span(name)));
    }
    results.implement(head.index(), required, candidate, syntax.typeParameterCount(member) !== 0);
    return true;
}

export function checkInterfaces(syntax: Syntax, bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
    results: mut<Conformance>, reports: mut<Reports>): boolean {
    const contracts = results.contracts;
    for (let index: uint32 = 0; index < contracts.groupCount(); index += 1) {
        const group = contracts.group(index);
        for (let slot: uint32 = 0; slot < rowCount(group); slot += 1) {
            const contract = rowAt(group, slot);
            const parent = contract.environment.owner.index();
            for (let member = parent + 1; member < bindings.count() && syntax.containingDeclaration(member) === parent; member += 1) {
                const required = bindings.declarationAt(member);
                if (!checkMember(syntax, bindings, types, formation, contract, required, results, reports)) return false;
            }
        }
    }
    return true;
}
