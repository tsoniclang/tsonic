import { is, Error, invalidRange, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { TypeApplication } from "../syntax/type-syntax.js";
import { routineStaticMethod, contractInterface } from "../syntax/declaration-roles.js";
import { Contract as Aggregate, Routine } from "../syntax/declaration.js";
import { typeParameters, typeParameterCount, headOf } from "../names/inputs.js";
import { type TypeId, type TypeRow, type TypeList } from "../types/type-rows.js";
import { typeSource } from "../names/symbol.js";
import { explicitCopy, implicitCopy, supportsCopy } from "../types/relations.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeConformance } from "../diagnostics/dimensions.js";
import { issueBIND01, issueBOUND01, issueSIG03, issueSIG04 } from "../diagnostics/codes.js";
import { kindInterface, kindNominal, kindVariable, kindVoid, kindWildcard } from "../types/domains.js";
import { sendable, shareable, type TransferCapability } from "../names/standard.js";
import { ThreadBounds, type ThreadUse } from "./threads.js";
import { matchPattern } from "../types/patterns.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { type Environment } from "../types/environments.js";
import type { Types } from "../types/formation.js";
import { inputPosition } from "../types/requirements.js";
import { Implementation, type Substitutions } from "../types/substitution.js";
import type { Annotations } from "./type-syntax.js";
import type { SignatureFormation } from "./annotations.js";

export class Contract implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly head: NodeId;
    readonly receiver: TypeId;
    readonly environment: Environment;

    constructor(site: NodeId, head: NodeId, receiver: TypeId, environment: Environment) {
        this.site = site;
        this.head = head;
        this.receiver = receiver;
        this.environment = environment;
    }
}

class ClaimGroup {
    private readonly first: uint32;
    private rest: Uint32Vector | null;

    constructor(first: uint32) {
        this.first = first;
        this.rest = null;
    }

    count(): uint32 { return this.rest === null ? 1 : 1 + this.rest.count(); }

    position(slot: uint32): uint32 {
        if (slot === 0) return this.first;
        if (this.rest === null) invalidRange("Invalid interface claim");
        return this.rest.at(slot - 1);
    }

    append(this: mut<ClaimGroup>, position: uint32, limit: uint32): void {
        if (this.rest === null) this.rest = new Uint32Vector(limit);
        this.rest.append(position);
    }
}

export class Contracts {
    private instances: PairIndex;
    private heads: PairIndex;
    private claims: List<Contract>;
    private groups: List<ClaimGroup>;
    private byType: PairIndex;

    constructor() {
        this.instances = new PairIndex();
        this.heads = new PairIndex();
        this.claims = createList<Contract>();
        this.groups = createList<ClaimGroup>();
        this.byType = new PairIndex();
    }

    atHead(head: NodeId): Contract {
        const index = this.heads.lookup(head.position, 0);
        if (index === null) throw new Error("Missing contract head");
        return rowAt(this.claims, index);
    }

    groupCount(): uint32 { return rowCount(this.groups); }

    group(index: owned<uint32>): borrow<ClaimGroup> { return rowAt(this.groups, index); }

    inGroup(group: ClaimGroup, slot: uint32): Contract {
        return rowAt(this.claims, group.position(slot));
    }

    groupIndex(type: TypeId): uint32 | null { return this.byType.lookup(type.position, 0); }

    private record(this: mut<Contracts>, syntax: Syntax, bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
        receiver: TypeId, claim: NodeId, reports: mut<Reports>): boolean {
        const head = headOf(syntax, claim);
        const role = bindings.sourceType(head);
        if (role === null) return true;
        const declaration = syntax.production(typeSource(role).site);
        if (!is<Aggregate>(declaration) || !declaration.role.same(contractInterface)) return true;
        const declared = syntax.span(bindings.nameNode(typeSource(role).owner));
        const site = syntax.span(claim);
        const arity = typeParameterCount(syntax, typeSource(role).site);
        const count: uint32 = is<TypeApplication>(syntax.production(claim)) ? syntax.childCount(claim) - 1 : 0;
        if (count !== 0 && arity === 0) return reports.report(Finding.difference(issueSIG04, syntax.span(head),
            declared, "TypeConstructor", "Type"));
        if (count !== arity) return reports.report(Finding.difference(issueSIG03, site, declared, arity, count));
        const variable = types.kind(receiver).same(kindVariable) ? types.variable(receiver) : null;
        const parent = variable === null ? null : bindings.parent(variable.declaration);
        const declaring = variable === null ? null : syntax.production(bindings.definition(variable.declaration));
        const self = parent !== null && !(is<Routine>(declaring) && declaring.modifiers.role.same(routineStaticMethod))
            ? formation.annotations.get(bindings.definition(parent)) : null;
        const argumentsList = formation.constraintArguments(syntax, bindings, types, claim, self, reports);
        if (argumentsList === null) return !reports.stopped();
        const contract = formation.annotations.get(typeSource(role).site);
        if (contract === null) throw new Error("Missing interface header");
        const match = new Implementation(contract, receiver);
        const environment = formation.editWork().substitutions.implementation(types, match, argumentsList, reports, site);
        if (environment === null) return !reports.stopped();
        const duplicate = this.instances.insert(receiver.position, environment.scope, claim.position);
        if (duplicate !== null) return reports.report(Finding.plain(issueBIND01,
            site, syntax.span(new Id<Node>(duplicate))));
        const position = rowCount(this.claims);
        if (this.heads.insert(head.position, 0, position) !== null) throw new Error("Duplicate contract head");
        appendRow(this.claims, new Contract(claim, head, receiver, environment));
        const next = rowCount(this.groups);
        const known = this.byType.insert(receiver.position, 0, next);
        if (known === null) appendRow(this.groups, new ClaimGroup(position));
        else editRow(this.groups, known).append(position, syntax.count());
        return true;
    }

    collect(this: mut<Contracts>, syntax: Syntax, bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
        index: uint32, reports: mut<Reports>): boolean {
        const definition = syntax.definition(index);
        const parameters = typeParameters(syntax, definition);
        if (parameters !== null) {
            for (let position: uint32 = 0; position < syntax.childCount(parameters); position += 1) {
                const binder = syntax.child(parameters, position);
                const variable = formation.annotations.get(binder);
                if (variable === null) throw new Error("Missing parameter declaration");
                for (let slot: uint32 = 1; slot < syntax.childCount(binder); slot += 1) {
                    if (!this.record(syntax, bindings, types, formation, variable, syntax.child(binder, slot), reports)) return false;
                }
            }
        }
        const declaration = syntax.production(definition);
        if (!is<Aggregate>(declaration) || declaration.header.implementations === null) return true;
        const list = declaration.header.implementations.of(definition);
        const receiver = formation.annotations.get(definition);
        if (receiver === null) throw new Error("Missing class header");
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            if (!this.record(syntax, bindings, types, formation, receiver, syntax.child(list, slot), reports)) return false;
        }
        return true;
    }
}

export function findClaim(types: mut<Types>, substitutions: mut<Substitutions>, claims: Contracts, receiver: TypeId,
    actual: TypeId, required: Contract, enclosing: Environment | null, context: Environment, reports: mut<Reports>, site: Span): NodeId | null {
    const expected = required.environment;
    const count = expected.count;
    if (!reports.admitWork(chargeConformance, count, site)) return null;
    let wanted = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const term = types.substitutionArgument(expected, slot);
        const outer = enclosing === null ? term : substitutions.project(types, enclosing, term, reports, site);
        if (outer === null) return null;
        const argument = substitutions.project(types, context, outer, reports, site);
        if (argument === null) return null;
        wanted.append(argument);
    }
    if (types.kind(actual).same(kindInterface)) {
        if (types.nominalOwner(actual).position !== expected.owner.position) return null;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (types.argument(actual, slot).position !== wanted.at(slot).position) return null;
        }
        return required.head;
    }
    return matchingClaim(types, substitutions, claims, receiver, actual, expected.owner, wanted, true, reports, site);
}

export function matchingClaim(types: mut<Types>, substitutions: mut<Substitutions>, claims: Contracts, receiver: TypeId,
    actual: TypeId, owner: DeclarationId, argumentsList: TypeList, patterns: boolean, reports: mut<Reports>, site: Span): NodeId | null {
    const nominal = types.kind(actual).same(kindNominal);
    const group = claims.groupIndex(receiver);
    if (group === null) return null;
    const offered = claims.group(group);
    for (let index: uint32 = 0; index < offered.count(); index += 1) {
        if (!reports.admitWork(chargeConformance, 1, site)) return null;
        const claim = claims.inGroup(offered, index);
        const candidate = claim.environment;
        if (candidate.owner.position !== owner.position) continue;
        if (!reports.admitWork(chargeConformance, argumentsList.count(), site)) return null;
        let compatible = true;
        for (let slot: uint32 = 0; slot < argumentsList.count(); slot += 1) {
            const wanted = argumentsList.at(slot);
            const template = types.substitutionArgument(candidate, slot);
            const provided = nominal ? substitutions.member(types, actual, template, reports, site) : template;
            if (provided === null) return null;
            if (provided.position === wanted.position) continue;
            if (patterns && (types.patterned(wanted) || types.patterned(provided))) {
                const match = matchPattern(types, provided, wanted, reports, site);
                if (match === null) return null;
                if (match.possible()) continue;
            }
            compatible = false;
            break;
        }
        if (compatible) return claim.head;
    }
    return null;
}

export function permitsThread(syntax: Syntax, types: Types, annotations: Annotations, owner: DeclarationId, slot: uint32,
    actual: TypeId, uses: mut<List<ThreadUse>>, reports: mut<Reports>, site: Span): boolean {
    if (types.bounds.threadBound(owner, slot, sendable)
        && !new ThreadBounds(syntax, types, annotations).supports(actual, sendable, uses, reports, site)) return false;
    return !types.bounds.threadBound(owner, slot, shareable)
        || new ThreadBounds(syntax, types, annotations).supports(actual, shareable, uses, reports, site);
}

export function permitsTransfer(types: Types, transfer: TransferCapability | null, actual: TypeId,
    reports: mut<Reports>, site: Span): boolean {
    if (transfer === null) return true;
    if (types.kind(actual).same(kindVoid)) return false;
    return transfer.moveOnly() || supportsCopy(types, actual, transfer.implicit() ? implicitCopy : explicitCopy, reports, site);
}

export function checkApplications(syntax: Syntax, types: mut<Types>, formation: mut<SignatureFormation>,
    claims: Contracts, uses: mut<List<ThreadUse>>, reports: mut<Reports>): boolean {
    const total = rowCount(formation.work().kinds.applications);
    for (let index: uint32 = 0; index < total; index += 1) {
        const application = rowAt(formation.work().kinds.applications, index);
        const target = application.target;
        const owner = application.owner;
        const parameters = typeParameters(syntax, syntax.definition(owner.position));
        if (parameters === null) throw new Error("Missing constrained binder");
        const count = syntax.childCount(parameters);
        if (!reports.admitWork(chargeConformance, count, syntax.span(target))) return false;
        let actuals = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const actual = formation.annotations.get(syntax.child(target, slot + 1));
            if (actual === null) break;
            actuals.append(actual);
        }
        if (actuals.count() !== count) continue;
        let context: Environment | null = null;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const transfer = types.bounds.transferBound(owner, slot);
            const group = claims.groupIndex(types.parameter(owner, slot));
            if (transfer === null && group === null && !types.bounds.threadConstrained(owner, slot)) continue;
            const binder = syntax.child(parameters, slot);
            const site = syntax.span(syntax.child(target, slot + 1));
            const actual = actuals.at(slot);
            if (types.kind(actual).same(kindWildcard)) continue;
            if (types.kind(actual).same(kindVariable)) formation.editWork().substitutions.requirements().value(types, actual, inputPosition, reports, site);
            if (types.kind(actual).same(kindVoid)
                || !permitsThread(syntax, types, formation.annotations, owner, slot, actual, uses, reports, site)
                || !permitsTransfer(types, transfer, actual, reports, site)) {
                if (reports.stopped() || !reports.report(Finding.plain(issueBOUND01, site, syntax.span(binder)))) return false;
                continue;
            }
            if (group === null) continue;
            const required = claims.group(group);
            if (context === null) {
                context = formation.editWork().substitutions.bind(types, owner, actuals, reports, syntax.span(target));
                if (reports.stopped()) return false;
                if (context === null) break;
            }
            const receiver = types.kind(actual).same(kindNominal)
                ? formation.annotations.get(syntax.definition(types.nominalOwner(actual).position)) : actual;
            if (receiver === null) throw new Error("Missing receiver declaration");
            for (let position: uint32 = 0; position < required.count(); position += 1) {
                if (!reports.admitWork(chargeConformance, 1, site)) return false;
                const bound = claims.inGroup(required, position);
                if (findClaim(types, formation.editWork().substitutions, claims, receiver, actual, bound, null, context, reports, site) === null) {
                    if (reports.stopped() || !reports.report(Finding.plain(issueBOUND01, site, syntax.span(bound.head)))) return false;
                }
            }
        }
    }
    return true;
}

export function acceptsRestrictions(types: mut<Types>, claims: Contracts, substitutions: mut<Substitutions>,
    required: TypeId, candidate: TypeId, parent: Environment, rename: Environment, reports: mut<Reports>, site: Span): boolean {
    const candidateGroup = claims.groupIndex(candidate);
    if (candidateGroup === null) return true;
    const requiredGroup = claims.groupIndex(required);
    if (requiredGroup === null) return false;
    const added = claims.group(candidateGroup);
    const offered = claims.group(requiredGroup);
    for (let slot: uint32 = 0; slot < added.count(); slot += 1) {
        if (!reports.admitWork(chargeConformance, 1, site)) return false;
        const extra = claims.inGroup(added, slot).environment;
        let found = false;
        for (let position: uint32 = 0; position < offered.count(); position += 1) {
            if (!reports.admitWork(chargeConformance, 1, site)) return false;
            const promise = claims.inGroup(offered, position).environment;
            if (extra.owner.position !== promise.owner.position) continue;
            found = true;
            for (let index: uint32 = 0; index < promise.count; index += 1) {
                const argument = types.substitutionArgument(promise, index);
                const applied = substitutions.project(types, parent, argument, reports, site);
                if (applied === null) return false;
                const renamed = substitutions.project(types, rename, applied, reports, site);
                if (renamed === null) return false;
                if (renamed.position !== types.substitutionArgument(extra, index).position) {
                    found = false;
                    break;
                }
            }
            if (found) break;
        }
        if (!found) return false;
    }
    return true;
}
