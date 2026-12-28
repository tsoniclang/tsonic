import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate, Routine, Field } from "../../syntax/nodes/declaration.js";
import { typeParameterCount, headOf } from "../../names/bindings/inputs.js";
import { typeSource } from "../../names/declarations/symbol.js";
import { explicitCopy, grantsTransfer, implicitCopy, CopyRequirement, supportsCopy, supportsPlain } from "../../types/relations/relations.js";
import { issueDROP01, issueFINISH01, issueBIND01, issueCAP01, issueCAP02, issueCAP03, issueSIG04 } from "../../diagnostics/codes.js";
import { grows, kindVoid, type Kind } from "../../types/domains/domains.js";
import { mutablePassing, ownedPassing, type PassingMode } from "../../types/rows/type-rows.js";
import { PlainCapability, plainStorage } from "../../names/declarations/standard.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { externalClass } from "../../syntax/nodes/production.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Types } from "../../types/formation/formation.js";
import type { Annotations } from "../inputs/type-syntax.js";
import { addressField, fieldElement } from "../inputs/categories.js";

export class Claim {
    readonly owner: uint32;
    readonly name: NodeId;
    readonly requirement: CopyRequirement | PlainCapability;

    constructor(owner: uint32, name: NodeId, requirement: CopyRequirement | PlainCapability) {
        this.owner = owner;
        this.name = name;
        this.requirement = requirement;
    }
}

function preventsClaim(bindings: Bindings, index: uint32, declaration: Aggregate, definition: NodeId): NodeId | null {
    const syntax = bindings.syntax();
    let decorator = declaration.header.decorator === null ? null : declaration.header.decorator.of(definition);
    for (let member = index + 1; decorator === null && member < bindings.count()
        && syntax.belongsTo(member, index); member += 1) {
        const site = syntax.definition(member);
        const method = syntax.production(site);
        if (is<Routine>(method) && method.modifiers.decorator !== null) decorator = method.modifiers.decorator.of(site);
    }
    return decorator;
}

export function declareCapabilities(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): List<Claim> | null {
    const syntax = bindings.syntax();
    let first = new PairIndex();
    let claims = createList<Claim>();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        const owner = bindings.declarationAt(index);
        const definition = bindings.definition(owner);
        const declaration = syntax.production(definition);
        if (!is<Aggregate>(declaration) || declaration.header.implementations === null) continue;
        const list = declaration.header.implementations.of(definition);
        let copySite: NodeId | null = null;
        let permission: CopyRequirement | null = null;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const claimSite = syntax.child(list, slot);
            const name = headOf(syntax, claimSite);
            const role = bindings.coreType(name);
            const requirement = role === null ? null : role.transferRequirement();
            if (role === null || (requirement === null && !role.isPlain())) {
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
            if (requirement !== null && requirement.moveOnly()) continue;
            const decorator = preventsClaim(bindings, index, declaration, definition);
            if (decorator !== null) {
                if (!reports.report(Finding.plain(issueCAP02, syntax.span(name), syntax.span(decorator)))) return null;
                continue;
            }
            if (requirement === null) {
                types.bounds.declarePlain(owner, null);
                appendRow(claims, new Claim(index, name, plainStorage));
            } else if (permission === null || !grantsTransfer(permission.grant, requirement)) {
                permission = requirement.implicit() ? implicitCopy : explicitCopy;
                copySite = name;
            }
        }
        if (copySite !== null && permission !== null) {
            types.bounds.declareTransfer(owner, null, permission.grant);
            appendRow(claims, new Claim(index, copySite, permission));
        }
    }
    return move(claims);
}

export function checkCapabilities(bindings: Bindings, types: mut<Types>, annotations: Annotations,
    claims: List<Claim>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let index: uint32 = 0; index < rowCount(claims); index += 1) {
        const claim = rowAt(claims, index);
        const foreign = externalClass(syntax.production(syntax.definition(claim.owner)));
        const native = foreign && syntax.fileOf(syntax.definition(claim.owner)).parsed.unit().described();
        for (let member = claim.owner + 1; member < bindings.count() && syntax.belongsTo(member, claim.owner); member += 1) {
            const field = syntax.definition(member);
            const data = syntax.production(field);
            if (!is<Field>(data)) continue;
            const stored = annotations.get(field);
            if (stored === null) continue;
            const site = syntax.span(data.annotation.of(field));
            // The platform copies the list of its own class, and needs a copy of each item for it.
            const element = foreign ? fieldElement(types, stored) : stored;
            const type = foreign && grows(types.kind(stored)) ? types.argument(stored, 0) : element;
            const mode = annotations.loans.access(data.annotation.of(field));
            const requirement = claim.requirement;
            const invalid = is<PlainCapability>(requirement)
                ? !mode.value() || (!(native && addressField(bindings, types, element)) && !supportsPlain(types, stored, reports, site))
                : mode.mutable() || (mode.value() && !supportsCopy(types, type, requirement, reports, site));
            if (invalid) {
                if (reports.stopped() || !reports.report(Finding.plain(issueCAP03, site, syntax.span(claim.name)))) return false;
            }
        }
    }
    return true;
}

export class ResourceMethod {
    private readonly declaration: DeclarationId;
    private readonly receiver: PassingMode;
    private readonly result: Kind;

    constructor(declaration: DeclarationId, receiver: PassingMode, result: Kind) {
        this.declaration = declaration;
        this.receiver = receiver;
        this.result = result;
    }

    check(bindings: Bindings, hooks: mut<PairIndex>, reports: mut<Reports>): boolean {
        const method = this.declaration;
        const role = bindings.decorator(method);
        if (role === null) throw new Error("Missing resource decorator");
        const parent = bindings.parent(method);
        const syntax = bindings.syntax();
        const definition = bindings.definition(method);
        const routine = syntax.production(definition);
        if (!is<Routine>(routine)) throw new Error("Expected resource method");
        const marker = routine.modifiers.decorator;
        const decorator = marker === null ? null : marker.of(definition);
        if (parent === null || decorator === null || role.isReferenceDecorator()) throw new Error("Invalid resource method");
        const drop = role.isDropDecorator();
        const index = parent.position;
        const existing = hooks.lookup(index, drop ? 1 : 0);
        const duplicate = hooks.insert(index, drop ? 0 : 1, method.position);
        const conflict = existing ?? (drop ? duplicate : null);
        if (conflict !== null || bindings.decorator(parent) !== null
            || typeParameterCount(syntax, definition) !== 0 || routine.parameters.inputs.count !== 0
            || !this.receiver.same(drop ? mutablePassing : ownedPassing) || !this.result.same(kindVoid)) {
            const related = conflict === null ? bindings.nameNode(parent) : syntax.definition(conflict);
            return reports.report(Finding.plain(drop ? issueDROP01 : issueFINISH01,
                syntax.span(decorator), syntax.span(related)));
        }
        return true;
    }
}
