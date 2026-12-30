import { scalarChoices } from "../../types/formation/scalar-choices.js";
import { type NumericOperator, opAdd, operatorSlot } from "../../syntax/tokens/operators.js";
import { scalarCount } from "../../types/builtins/open-numbers.js";
import {
    is,
    move,
    Error,
    invalidRange,
    type borrow,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate } from "../../syntax/nodes/declaration.js";
import { requiredCount, writtenCount } from "../../names/bindings/arguments.js";
import { typeParameterCount, headOf } from "../../names/bindings/inputs.js";
import { type TypeId, type TypeRow, type TypeList } from "../../types/rows/type-rows.js";
import { typeSource } from "../../names/declarations/symbol.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { issueBIND01, issueSIG03, issueSIG04 } from "../../diagnostics/codes.js";
import { kindInterface, kindNominal, kindVariable } from "../../types/domains/domains.js";
import { matchPattern } from "../../types/relations/patterns.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import { Implementation, sameHead, type Substitutions } from "../../types/relations/substitution.js";
import type { SignatureFormation } from "../types/annotations.js";

export class OperatorEvidence implements ImplicitlyCopyable {
    readonly result: TypeId;
    readonly method: DeclarationId | null;
    readonly scope: Environment | null;

    constructor(result: TypeId, method: DeclarationId | null, scope: Environment | null) {
        this.result = result;
        this.method = method;
        this.scope = scope;
    }
}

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

    count(): uint32 {
        return this.rest === null ? 1 : 1 + this.rest.count();
    }

    position(slot: uint32): uint32 {
        if (slot === 0) {
            return this.first;
        }
        if (this.rest === null) {
            invalidRange("Invalid interface claim");
        }
        return this.rest.at(slot - 1);
    }

    append(this: mut<ClaimGroup>, position: uint32, limit: uint32): void {
        if (this.rest === null) {
            this.rest = new Uint32Vector(limit);
        }
        this.rest.append(position);
    }
}

class WrittenClaim implements ImplicitlyCopyable {
    readonly receiver: TypeId;
    readonly site: NodeId;

    constructor(receiver: TypeId, site: NodeId) {
        this.receiver = receiver;
        this.site = site;
    }
}

function headerOf(formation: SignatureFormation, declaration: NodeId): TypeId {
    const contract = formation.annotations.get(declaration);
    if (contract === null) {
        throw new Error("Missing interface header");
    }
    return contract;
}

export class OperatorUse implements ImplicitlyCopyable {
    readonly operator: NumericOperator;
    readonly left: TypeId;
    readonly right: TypeId;
    readonly site: NodeId;
    constructor(operator: NumericOperator, left: TypeId, right: TypeId, site: NodeId) {
        this.operator = operator;
        this.left = left;
        this.right = right;
        this.site = site;
    }

    // Infer a static method's own binders from both inputs. Recheck the projected
    // signature exactly, including repeated occurrences of a binder.
    private method(
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        method: DeclarationId,
        reports: mut<Reports>,
    ): OperatorEvidence | null {
        const left = this.left;
        const right = this.right;
        const site = bindings.syntax().span(this.site);
        const definition = bindings.definition(method);
        const signature = formation.annotations.get(definition);
        if (signature === null || types.parameterCount(signature) !== 2 || types.hasNonReadInput(signature)) {
            return null;
        }
        const origins = types.resultBinding(signature);
        if (!origins.access.value() || origins.count() !== 0) {
            return null;
        }
        const arity = typeParameterCount(bindings.syntax(), definition);
        if (arity === 0) {
            return types.parameterType(signature, 0).same(left) && types.parameterType(signature, 1).same(right)
                ? new OperatorEvidence(types.resultType(signature), method, null)
                : null;
        }
        if (!reports.admitWork(chargeConformance, arity, site)) {
            return null;
        }
        let variables = new PairIndex();
        let patterns = new IdList<TypeRow>();
        let values = new IdList<TypeRow>();
        patterns.append(types.parameterType(signature, 1));
        patterns.append(types.parameterType(signature, 0));
        values.append(right);
        values.append(left);
        while (patterns.count() !== 0) {
            const pattern = patterns.pop();
            const actual = values.pop();
            if (types.kind(pattern).same(kindVariable) && types.variable(pattern).declaration.same(method)) {
                const previous = variables.insert(types.variable(pattern).position, 0, actual.position);
                if (previous !== null && previous !== actual.position) {
                    return null;
                }
                continue;
            }
            if (pattern.same(actual)) {
                continue;
            }
            if (!sameHead(types, pattern, actual)) {
                return null;
            }
            const width = types.argumentCount(pattern);
            if (width !== types.argumentCount(actual) || !reports.admitWork(chargeConformance, width, site)) {
                return null;
            }
            for (let i: uint32 = 0; i < width; i += 1) {
                patterns.append(types.argument(pattern, i));
                values.append(types.argument(actual, i));
            }
        }
        let argumentsList = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < arity; i += 1) {
            const found = variables.lookup(i, 0);
            if (found === null) {
                return null;
            }
            argumentsList.append(new Id<TypeRow>(found));
        }
        const scope = formation.substitutions.bind(types, method, argumentsList, reports, site);
        if (scope === null) {
            return null;
        }
        const applied = formation.substitutions.project(types, scope, signature, reports, site);
        if (
            applied === null ||
            !types.parameterType(applied, 0).same(left) ||
            !types.parameterType(applied, 1).same(right)
        ) {
            return null;
        }
        return new OperatorEvidence(types.resultType(applied), method, scope);
    }

    // Look up the two operand families once for each ordered pair. The expected result
    // never breaks a tie. A slot requirement does not add a declaration to either family.
    candidates(
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        reports: mut<Reports>,
    ): List<OperatorEvidence> {
        const left = this.left;
        const right = this.right;
        const operator = this.operator;
        const site = bindings.syntax().span(this.site);
        let matches = createList<OperatorEvidence>();
        if (left.same(right)) {
            const set = scalarChoices(types, left);
            if (set !== null && (set.numeric() || (operator.same(opAdd) && !set.at(scalarCount - 2)))) {
                appendRow(matches, new OperatorEvidence(left, null, null));
                return move(matches);
            }
        }
        const slot = operatorSlot(operator);
        if (slot === null) {
            return move(matches);
        }
        for (let side: uint32 = 0; side < 2; side += 1) {
            const type = side === 0 ? left : right;
            if (!types.kind(type).same(kindNominal)) {
                continue;
            }
            const owner = types.nominalOwner(type);
            if (side !== 0 && types.kind(left).same(kindNominal) && types.nominalOwner(left).same(owner)) {
                continue;
            }
            const family = bindings.operatorFamily(owner, slot);
            if (family === null) {
                continue;
            }
            if (!reports.admitWork(chargeConformance, family.count(), site)) {
                return move(matches);
            }
            for (let i: uint32 = 0; i < family.count(); i += 1) {
                const method = bindings.overload(family, i);
                const match = this.method(bindings, types, formation, method, reports);
                if (match !== null) {
                    appendRow(matches, match);
                }
            }
        }
        return move(matches);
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
        if (index === null) {
            throw new Error("Missing contract head");
        }
        return rowAt(this.claims, index);
    }

    groupCount(): uint32 {
        return rowCount(this.groups);
    }

    group(index: owned<uint32>): borrow<ClaimGroup> {
        return rowAt(this.groups, index);
    }

    inGroup(group: ClaimGroup, slot: uint32): Contract {
        return rowAt(this.claims, group.position(slot));
    }

    groupIndex(type: TypeId): uint32 | null {
        return this.byType.lookup(type.position, 0);
    }

    private record(
        this: mut<Contracts>,
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        written: WrittenClaim,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const receiver = written.receiver;
        const claim = written.site;
        const head = headOf(syntax, claim);
        const role = bindings.sourceType(head);
        if (role === null) {
            return true;
        }
        const declaration = syntax.production(typeSource(role).site);
        if (!is<Aggregate>(declaration) || !declaration.role.same(contractInterface)) {
            return true;
        }
        const declared = syntax.span(bindings.nameNode(typeSource(role).owner));
        const site = syntax.span(claim);
        const arity = typeParameterCount(syntax, typeSource(role).site);
        const count = writtenCount(syntax, claim);
        const least = requiredCount(syntax, typeSource(role).site);
        if (count !== 0 && arity === 0) {
            return reports.report(
                Finding.difference(issueSIG04, syntax.span(head), declared, "TypeConstructor", "Type"),
            );
        }
        if (count > arity || count < least) {
            return reports.report(Finding.difference(issueSIG03, site, declared, count < least ? least : arity, count));
        }
        const self = receiver;
        let argumentsList = formation.constraintArguments(bindings, types, claim, self, reports);
        if (argumentsList === null) {
            return !reports.stopped();
        }
        // Defaults are scoped to interface self. Written arguments already used the receiver.
        if (count < arity) {
            const relative = types.environment(typeSource(role).owner, new IdList<TypeRow>(), receiver);
            for (let slot = count; slot < arity; slot += 1) {
                const actual = formation.substitutions.project(types, relative, argumentsList.at(slot), reports, site);
                if (actual === null) {
                    return !reports.stopped();
                }
                argumentsList.replace(slot, actual);
            }
        }
        const match = new Implementation(headerOf(formation, typeSource(role).site), receiver);
        const environment = formation.substitutions.implementation(types, match, argumentsList, reports, site);
        return environment === null ? !reports.stopped() : this.add(syntax, written, environment, reports);
    }

    private add(
        this: mut<Contracts>,
        syntax: Syntax,
        written: WrittenClaim,
        environment: Environment,
        reports: mut<Reports>,
    ): boolean {
        const receiver = written.receiver;
        const claim = written.site;
        const head = headOf(syntax, claim);
        const duplicate = this.instances.insert(receiver.position, environment.scope, claim.position);
        if (duplicate !== null) {
            return reports.report(Finding.plain(issueBIND01, syntax.span(claim), syntax.span(new Id<Node>(duplicate))));
        }
        const position = rowCount(this.claims);
        if (this.heads.insert(head.position, 0, position) !== null) {
            throw new Error("Duplicate contract head");
        }
        appendRow(this.claims, new Contract(claim, head, receiver, environment));
        const next = rowCount(this.groups);
        const known = this.byType.insert(receiver.position, 0, next);
        if (known === null) {
            appendRow(this.groups, new ClaimGroup(position));
        } else {
            editRow(this.groups, known).append(position, syntax.count());
        }
        return true;
    }

    collect(
        this: mut<Contracts>,
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        index: uint32,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const definition = syntax.definition(index);
        const declaration = syntax.production(definition);
        if (!is<Aggregate>(declaration) || declaration.header.implementations === null) {
            return true;
        }
        const list = declaration.header.implementations.of(definition);
        const receiver = formation.annotations.get(definition);
        if (receiver === null) {
            throw new Error("Missing class header");
        }
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            if (
                !this.record(bindings, types, formation, new WrittenClaim(receiver, syntax.child(list, slot)), reports)
            ) {
                return false;
            }
        }
        return true;
    }
}

// A type, and the arguments of the interface that it shall have.
class Asked {
    readonly actual: TypeId;
    readonly inputs: borrow<TypeList, inputs>;
    readonly patterns: boolean;

    constructor(actual: TypeId, inputs: TypeList, patterns: boolean) {
        this.actual = actual;
        this.inputs = inputs;
        this.patterns = patterns;
    }
}

// An interface with the arguments that a type has for it, each once, and the claims that say so.
export class Offered {
    types: TypeList;
    sites: IdList<Node>;

    constructor() {
        this.types = new IdList<TypeRow>();
        this.sites = new IdList<Node>();
    }

    add(this: mut<Offered>, type: TypeId, site: NodeId): void {
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            if (this.types.at(i).same(type)) {
                return;
            }
        }
        this.types.append(type);
        this.sites.append(site);
    }
}

// One conformance question, charged at the site that asked it.
export class ClaimSearch {
    private types: mut<Types, types>;
    private substitutions: mut<Substitutions, substitutions>;
    private readonly claims: borrow<Contracts, claims>;
    private reports: mut<Reports, reports>;
    private readonly site: Span;

    constructor(
        types: mut<Types>,
        substitutions: mut<Substitutions>,
        claims: Contracts,
        reports: mut<Reports>,
        site: Span,
    ) {
        this.types = types;
        this.substitutions = substitutions;
        this.claims = claims;
        this.reports = reports;
        this.site = site;
    }

    matching(
        this: mut<ClaimSearch>,
        receiver: TypeId,
        actual: TypeId,
        owner: DeclarationId,
        argumentsList: TypeList,
        patterns: boolean,
    ): NodeId | null {
        const group = this.claims.groupIndex(receiver);
        if (group === null) {
            return null;
        }
        const asked = new Asked(actual, argumentsList, patterns);
        const count = this.claims.group(group).count();
        for (let index: uint32 = 0; index < count; index += 1) {
            if (!this.reports.admitWork(chargeConformance, 1, this.site)) {
                return null;
            }
            const claim = this.claims.inGroup(this.claims.group(group), index);
            if (claim.environment.owner.position !== owner.position) {
                continue;
            }
            if (this.compatible(asked, claim.environment)) {
                return claim.head;
            }
            if (this.reports.stopped()) {
                return null;
            }
        }
        return null;
    }

    // What the type says about an interface.
    offered(this: mut<ClaimSearch>, receiver: TypeId, actual: TypeId, owner: DeclarationId): Offered {
        let found = new Offered();
        const group = this.claims.groupIndex(receiver);
        if (group === null) {
            return move(found);
        }
        const count = this.claims.group(group).count();
        for (let index: uint32 = 0; index < count; index += 1) {
            if (!this.reports.admitWork(chargeConformance, 1, this.site)) {
                return move(found);
            }
            const claim = this.claims.inGroup(this.claims.group(group), index);
            if (claim.environment.owner.same(owner)) {
                this.offer(found, actual, claim);
            }
        }
        return move(found);
    }

    private offer(this: mut<ClaimSearch>, found: mut<Offered>, actual: TypeId, claim: Contract): void {
        let types: mut<Types> = this.types;
        let substitutions: mut<Substitutions> = this.substitutions;
        let reports: mut<Reports> = this.reports;
        const site = this.site;
        let items = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < claim.environment.count; slot += 1) {
            const written = types.substitutionArgument(claim.environment, slot);
            const type = types.kind(actual).same(kindNominal)
                ? substitutions.member(types, actual, written, reports, site)
                : written;
            if (type === null) {
                return;
            }
            items.append(type);
        }
        found.add(types.nominal(claim.environment.owner, items, kindInterface), claim.site);
    }

    private compatible(this: mut<ClaimSearch>, asked: Asked, candidate: Environment): boolean {
        let types: mut<Types> = this.types;
        let substitutions: mut<Substitutions> = this.substitutions;
        let reports: mut<Reports> = this.reports;
        const site = this.site;
        const actual = asked.actual;
        const count = asked.inputs.count();
        const nominal = types.kind(actual).same(kindNominal);
        if (!reports.admitWork(chargeConformance, count, site)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const wanted = asked.inputs.at(slot);
            const template = types.substitutionArgument(candidate, slot);
            const provided = nominal ? substitutions.member(types, actual, template, reports, site) : template;
            if (provided === null) {
                return false;
            }
            if (provided.position === wanted.position) {
                continue;
            }
            if (!asked.patterns || (!types.patterned(wanted) && !types.patterned(provided))) {
                return false;
            }
            const match = matchPattern(types, provided, wanted, reports, site);
            if (match === null || !match.possible()) {
                return false;
            }
        }
        return true;
    }
}
