import type { Syntax } from "../../syntax/tree/tree.js";
import { slotClone } from "../../syntax/tokens/operators.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import type { Annotations } from "../inputs/type-syntax.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate, Routine, Field } from "../../syntax/nodes/declaration.js";
import { typeParameterCount, headOf } from "../../names/bindings/inputs.js";
import { TypeBinder, typeSource } from "../../names/declarations/symbol.js";
import {
    explicitCopy,
    grantsTransfer,
    implicitCopy,
    CopyRequirement,
    supportsCopy,
    supportsPlain,
} from "../../types/relations/relations.js";
import {
    issueDROP01,
    issueFINISH01,
    issueBIND01,
    issueCAP01,
    issueCAP02,
    issueCAP03,
    issueSIG04,
} from "../../diagnostics/codes.js";
import { grows, kindVoid, type Kind } from "../../types/domains/domains.js";
import { mutablePassing, ownedPassing, type PassingMode } from "../../types/rows/type-rows.js";
import { PlainCapability, plainStorage, ThreadCapability } from "../../names/declarations/standard.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { externalClass } from "../../syntax/nodes/production.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Types } from "../../types/formation/formation.js";
import { ThreadBounds, ThreadClaim } from "./threads.js";
import { boundAt, boundCount, writtenCount } from "../../names/bindings/arguments.js";
import { addressField, fieldElement } from "../inputs/categories.js";

type Requirement = CopyRequirement | PlainCapability | ThreadCapability;

export class Claim {
    readonly owner: uint32;
    readonly name: NodeId;
    readonly requirement: Requirement;

    constructor(owner: uint32, name: NodeId, requirement: Requirement) {
        this.owner = owner;
        this.name = name;
        this.requirement = requirement;
    }
}

function preventsClaim(
    bindings: Bindings,
    index: uint32,
    declaration: Aggregate,
    definition: NodeId,
    hook: boolean,
): NodeId | null {
    const syntax = bindings.syntax();
    let decorator = declaration.header.decorator === null ? null : declaration.header.decorator.of(definition);
    for (
        let member = index + 1;
        decorator === null && member < bindings.count() && syntax.belongsTo(member, index);
        member += 1
    ) {
        if (hook && bindings.hasDropDecorator(bindings.declarationAt(member))) {
            continue;
        }
        const site = syntax.definition(member);
        const method = syntax.production(site);
        if (is<Routine>(method) && method.modifiers.decorator !== null) {
            decorator = method.modifiers.decorator.of(site);
        }
    }
    return decorator;
}

// Only a direct type parameter of the class may stand in a condition.
function conditionParameter(bindings: Bindings, owner: DeclarationId, site: NodeId): TypeBinder | null {
    const syntax = bindings.syntax();
    if (syntax.childCount(site) !== 0) {
        return null;
    }
    const binder = bindings.sourceType(site);
    if (!is<TypeBinder>(binder) || !binder.declaration.owner.same(owner)) {
        return null;
    }
    const declaration = binder.declaration.site;
    if (boundCount(syntax, declaration) === 1) {
        const role = bindings.coreType(headOf(syntax, boundAt(syntax, declaration, 0)));
        if (role !== null && (role.isConstructorBound() || role.isComptimeOperation())) {
            return null;
        }
    }
    return binder;
}

function conditions(bindings: Bindings, owner: DeclarationId, claim: NodeId, reports: mut<Reports>): PairIndex | null {
    const syntax = bindings.syntax();
    let result = new PairIndex();
    for (let i: uint32 = 2; i < syntax.childCount(claim); i += 1) {
        const site = syntax.child(claim, i);
        const head = bindings.coreType(headOf(syntax, site));
        const capability = head === null ? null : head.threadRequirement();
        const binder =
            writtenCount(syntax, site) === 1 ? conditionParameter(bindings, owner, syntax.child(site, 1)) : null;
        if (capability === null || binder === null) {
            if (!reports.report(Finding.plain(issueCAP01, syntax.span(site), null))) {
                return null;
            }
        } else {
            result.insert(binder.position, capability.send ? 1 : 0, 0);
        }
    }
    return move(result);
}

function capability(bindings: Bindings, claim: NodeId, reports: mut<Reports>): CoreDeclaration | null {
    const syntax = bindings.syntax();
    const name = headOf(syntax, claim);
    const role = bindings.coreType(name);
    if (role !== null && role.operatorRequirement() !== null) {
        return null;
    }
    if (role !== null && role.isUnsafeClaim()) {
        const inner = writtenCount(syntax, claim) === 0 ? null : syntax.child(claim, 1);
        const target = inner === null || syntax.childCount(inner) !== 0 ? null : bindings.coreType(inner);
        if (target !== null && target.threadRequirement() !== null) {
            return target;
        }
        reports.report(Finding.plain(issueCAP01, syntax.span(name), null));
        return null;
    }
    if (
        role !== null &&
        ((role.isCapability() && !role.isNonNull()) || role.isThreadBound() || role.isMustNotSuspend())
    ) {
        if (name.position === claim.position) {
            return role;
        }
        reports.report(Finding.difference(issueSIG04, syntax.span(name), null, "TypeConstructor", "Type"));
        return null;
    }
    const source = bindings.sourceType(name);
    const target = source === null ? null : syntax.production(typeSource(source).site);
    if (role === null && (target === null || (is<Aggregate>(target) && target.role.same(contractInterface)))) {
        return null;
    }
    const origin = source === null ? null : syntax.span(typeSource(source).site);
    reports.report(Finding.plain(issueCAP01, syntax.span(name), origin));
    return null;
}

class ThreadClaims {
    private affinity: NodeId | null;
    private positive: NodeId | null;

    constructor() {
        this.affinity = null;
        this.positive = null;
    }

    record(this: mut<ThreadClaims>, syntax: Syntax, confined: boolean, name: NodeId, reports: mut<Reports>): boolean {
        const other = confined ? this.positive : this.affinity;
        if (confined) {
            this.affinity = name;
        } else {
            this.positive = name;
        }
        return other === null || reports.report(Finding.plain(issueCAP03, syntax.span(name), syntax.span(other)));
    }
}

function threadClaim(
    bindings: Bindings,
    types: mut<Types>,
    claim: Claim,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    const thread = claim.requirement;
    if (!is<ThreadCapability>(thread)) {
        throw new Error("Expected a thread capability");
    }
    const owner = bindings.declarationAt(claim.owner);
    if (!site.same(claim.name)) {
        const needs = conditions(bindings, owner, site, reports);
        if (needs === null) {
            return false;
        }
        types.bounds.trust(owner, thread, move(needs));
        return true;
    }
    const syntax = bindings.syntax();
    if (!externalClass(syntax.production(bindings.definition(owner)))) {
        types.bounds.stateThread(owner, thread);
        return true;
    }
    const hint = thread.send
        ? "Write implements Unsafe<Send> for a native guarantee."
        : "Write implements Unsafe<Sync> for a native guarantee.";
    return reports.report(Finding.hinted(issueCAP03, syntax.span(claim.name), null, hint));
}

export function declareCapabilities(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): List<Claim> | null {
    const syntax = bindings.syntax();
    let first = new PairIndex();
    let claims = createList<Claim>();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        const owner = bindings.declarationAt(index);
        const definition = bindings.definition(owner);
        const declaration = syntax.production(definition);
        if (!is<Aggregate>(declaration) || declaration.header.implementations === null) {
            continue;
        }
        const list = declaration.header.implementations.of(definition);
        let copySite: NodeId | null = null;
        let threads = new ThreadClaims();
        let permission: CopyRequirement | null = null;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const claimSite = syntax.child(list, slot);
            const name = headOf(syntax, claimSite);
            const role = capability(bindings, claimSite, reports);
            if (reports.stopped()) {
                return null;
            }
            if (role === null) {
                continue;
            }
            const previous = first.insert(index, role.id.position, slot);
            if (previous !== null) {
                if (
                    !reports.report(
                        Finding.plain(issueBIND01, syntax.span(name), syntax.span(syntax.child(list, previous))),
                    )
                ) {
                    return null;
                }
                continue;
            }
            if (role.isMustNotSuspend()) {
                types.bounds.excludeSuspension(owner);
                continue;
            }
            if (role.isThreadBound() || role.threadRequirement() !== null) {
                if (!threads.record(syntax, role.isThreadBound(), name, reports)) {
                    return null;
                }
                if (role.isThreadBound()) {
                    types.bounds.confine(owner);
                }
                const thread = role.threadRequirement();
                if (thread === null) {
                    continue;
                }
                const claim = new Claim(index, name, thread);
                if (!threadClaim(bindings, types, claim, claimSite, reports)) {
                    return null;
                }
                if (claimSite.same(name) && !externalClass(declaration)) {
                    appendRow(claims, move(claim));
                }
                continue;
            }
            const requirement = role.transferRequirement();
            const hook =
                requirement !== null && !requirement.implicit() && bindings.operatorFamily(owner, slotClone) !== null;
            const decorator = preventsClaim(bindings, index, declaration, definition, hook);
            if (decorator !== null) {
                if (!reports.report(Finding.plain(issueCAP02, syntax.span(name), syntax.span(decorator)))) {
                    return null;
                }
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

// An external class promising Clone without Copy must supply a checked [operators.clone]
// even when unused. Only a class of the program can derive an explicit clone from its fields.
export function checkCapabilities(
    bindings: Bindings,
    bounds: ThreadBounds,
    claims: List<Claim>,
    demands: mut<List<ThreadClaim>>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    const types: borrow<Types> = bounds.types;
    const annotations: borrow<Annotations> = bounds.annotations;
    for (let index: uint32 = 0; index < rowCount(claims); index += 1) {
        const claim = rowAt(claims, index);
        const requirement = claim.requirement;
        const definition = syntax.definition(claim.owner);
        if (is<ThreadCapability>(requirement)) {
            const type = annotations.get(definition);
            if (type === null) {
                continue;
            }
            const demand = new ThreadClaim(syntax.span(claim.name), type, requirement);
            if (!bounds.supports(demand, reports)) {
                if (reports.stopped() || !reports.report(Finding.plain(issueCAP03, demand.site, null))) {
                    return false;
                }
            } else if (!syntax.outlined(definition)) {
                appendRow(demands, demand);
            }
            continue;
        }
        const foreign = externalClass(syntax.production(definition));
        if (is<CopyRequirement>(requirement) && !requirement.grant.implicit()) {
            // The operator contract checks the sole read receiver and owned Self result.
            if (bindings.operatorFamily(bindings.declarationAt(claim.owner), slotClone) !== null) {
                continue;
            }
            if (foreign) {
                const advice = "An external class that promises Clone must declare [operators.clone].";
                if (!reports.report(Finding.hinted(issueCAP02, syntax.span(claim.name), null, advice))) {
                    return false;
                }
                continue;
            }
        }
        const native = foreign && syntax.fileOf(syntax.definition(claim.owner)).parsed.unit().described();
        for (
            let member = claim.owner + 1;
            member < bindings.count() && syntax.belongsTo(member, claim.owner);
            member += 1
        ) {
            const field = syntax.definition(member);
            const data = syntax.production(field);
            if (!is<Field>(data)) {
                continue;
            }
            const stored = annotations.get(field);
            if (stored === null) {
                continue;
            }
            const site = syntax.span(data.annotation.of(field));
            // The platform copies the list of its own class, and needs a copy of each item for it.
            const element = foreign ? fieldElement(types, stored) : stored;
            const type = foreign && grows(types.kind(stored)) ? types.argument(stored, 0) : element;
            const mode = annotations.loans.access(data.annotation.of(field));
            const invalid = is<PlainCapability>(requirement)
                ? !mode.value() ||
                  (!(native && addressField(bindings, types, element)) && !supportsPlain(types, stored, reports, site))
                : mode.mutable() || (mode.value() && !supportsCopy(types, type, requirement, reports, site));
            if (invalid) {
                if (reports.stopped() || !reports.report(Finding.plain(issueCAP03, site, syntax.span(claim.name)))) {
                    return false;
                }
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
        if (role === null) {
            throw new Error("Missing resource decorator");
        }
        const parent = bindings.parent(method);
        const syntax = bindings.syntax();
        const definition = bindings.definition(method);
        const routine = syntax.production(definition);
        if (!is<Routine>(routine)) {
            throw new Error("Expected resource method");
        }
        const marker = routine.modifiers.decorator;
        const decorator = marker === null ? null : marker.of(definition);
        if (parent === null || decorator === null || role.isReferenceDecorator()) {
            throw new Error("Invalid resource method");
        }
        const drop = role.isDropDecorator();
        const index = parent.position;
        const existing = hooks.lookup(index, drop ? 1 : 0);
        const duplicate = hooks.insert(index, drop ? 0 : 1, method.position);
        const conflict = existing ?? (drop ? duplicate : null);
        if (
            conflict !== null ||
            bindings.decorator(parent) !== null ||
            typeParameterCount(syntax, definition) !== 0 ||
            routine.parameters.inputs.count !== 0 ||
            !this.receiver.same(drop ? mutablePassing : ownedPassing) ||
            !this.result.same(kindVoid)
        ) {
            const related = conflict === null ? bindings.nameNode(parent) : syntax.definition(conflict);
            return reports.report(
                Finding.plain(drop ? issueDROP01 : issueFINISH01, syntax.span(decorator), syntax.span(related)),
            );
        }
        return true;
    }
}
