import { expandOrigins } from "../../types/relations/origin-projection.js";
import { OperatorRequirement } from "../../names/declarations/core.js";
import { type NumericOperator, opAdd, operatorSlot } from "../../syntax/tokens/operators.js";
import { OperatorBound } from "../../types/formation/bounds.js";
import { type TypeRange, noArguments } from "../../types/rows/type-rows.js";
import { scalarCount } from "../../types/builtins/open-numbers.js";
import { issueBOUND01 } from "../../diagnostics/codes.js";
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
import { TypeSequence, UnionType } from "../../syntax/nodes/type-syntax.js";
import { contractInterface, sequenceRecord } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate, TypeAlias } from "../../syntax/nodes/declaration.js";
import { boundAt, boundCount, entriesOf, requiredCount, writtenCount } from "../../names/bindings/arguments.js";
import { typeParameters, typeParameterCount, headOf } from "../../names/bindings/inputs.js";
import { type TypeId, type TypeRow, type TypeList } from "../../types/rows/type-rows.js";
import { typeSource } from "../../names/declarations/symbol.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { issueBIND01, issueKIND01, issueSIG03, issueSIG04 } from "../../diagnostics/codes.js";
import { kindInterface, kindNominal, kindRecord, kindVariable } from "../../types/domains/domains.js";
import { matchPattern } from "../../types/relations/patterns.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { beside, type DeclarationId } from "../../names/declarations/declaration.js";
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
import { RecordFields } from "../../types/rows/records.js";
import { Implementation, sameHead, type Substitutions } from "../../types/relations/substitution.js";
import type { SignatureFormation } from "../types/annotations.js";

export class OperatorEvidence implements ImplicitlyCopyable {
    readonly result: TypeId;
    readonly method: DeclarationId | null;
    readonly actuals: TypeRange;

    constructor(result: TypeId, method: DeclarationId | null, actuals: TypeRange) {
        this.result = result;
        this.method = method;
        this.actuals = actuals;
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

// The class or the interface around a method, whose type `this` a bound of the method can name.
function selfOf(bindings: Bindings, types: Types, formation: SignatureFormation, receiver: TypeId): TypeId | null {
    if (!types.kind(receiver).same(kindVariable)) {
        return null;
    }
    const declaration = types.variable(receiver).declaration;
    const parent = bindings.parent(declaration);
    const declaring = bindings.syntax().production(bindings.definition(declaration));
    if (parent === null || beside(declaring)) {
        return null;
    }
    return formation.annotations.get(bindings.definition(parent));
}

// Whether the bound is written as a type and not as the name of an interface or a capability.
function writtenAsType(bindings: Bindings, bound: NodeId): boolean {
    const syntax = bindings.syntax();
    const form = syntax.production(bound);
    if (is<UnionType>(form)) {
        return true;
    }
    if (is<TypeSequence>(form)) {
        return form.role.same(sequenceRecord);
    }
    const head = headOf(syntax, bound);
    if (bindings.coreType(head) !== null) {
        return false;
    }
    const source = bindings.sourceType(head);
    return source !== null && is<TypeAlias>(syntax.production(typeSource(source).site));
}

function headerOf(formation: SignatureFormation, declaration: NodeId): TypeId {
    const contract = formation.annotations.get(declaration);
    if (contract === null) {
        throw new Error("Missing interface header");
    }
    return contract;
}

// Adds the fields of a record type. False if one of them is there with another type.
function join(types: Types, record: TypeId, fields: mut<RecordFields>): boolean {
    let same = true;
    const known = fields.count();
    for (let position: uint32 = 0; position < types.argumentCount(record); position += 1) {
        const name = types.fieldName(record, position);
        const type = types.argument(record, position);
        let found = false;
        for (let at: uint32 = 0; at < known; at += 1) {
            if (fields.names.at(at) !== name) {
                continue;
            }
            found = true;
            if (!fields.type(at).same(type)) {
                same = false;
            }
        }
        if (!found) {
            fields.append(name, type);
        }
    }
    return same;
}

// Infer a static method's own binders from both inputs. Recheck the projected
// signature exactly, including repeated occurrences of a binder.
function operatorMethod(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    method: DeclarationId,
    left: TypeId,
    right: TypeId,
    site: Span,
    reports: mut<Reports>,
): OperatorEvidence | null {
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
            ? new OperatorEvidence(types.resultType(signature), method, noArguments)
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
    return new OperatorEvidence(types.resultType(applied), method, scope.actuals);
}

export function requiredOperator(
    types: Types,
    left: TypeId,
    operator: NumericOperator,
    right: TypeId,
): OperatorBound | null {
    for (let index: uint32 = 0; ; index += 1) {
        const bound = types.bounds.operatorAt(left, index);
        if (bound === null || (bound.requirement.operator.same(operator) && bound.right.same(right))) {
            return bound;
        }
    }
}

function independentResult(types: Types, result: TypeId, reports: mut<Reports>, site: Span): boolean {
    const paths = expandOrigins(types, result, true, reports, site);
    return paths !== null && rowCount(paths) === 0;
}

// Look up the two operand families once for each ordered pair. The expected result
// never breaks a tie. A requirement can supply evidence only for an open parameter.
export function operatorEvidence(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    operator: NumericOperator,
    left: TypeId,
    right: TypeId,
    site: Span,
    reports: mut<Reports>,
): OperatorEvidence | null {
    if (left.same(right)) {
        const set = types.scalars(left);
        if (set !== null && (set.numeric() || (operator.same(opAdd) && !set.at(scalarCount - 2)))) {
            return new OperatorEvidence(left, null, noArguments);
        }
    }
    const bound = requiredOperator(types, left, operator, right);
    if (bound !== null) {
        return independentResult(types, bound.result, reports, site)
            ? new OperatorEvidence(bound.result, null, noArguments)
            : null;
    }
    const slot = operatorSlot(operator);
    if (slot === null) {
        return null;
    }
    let chosen: OperatorEvidence | null = null;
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
            return null;
        }
        for (let i: uint32 = 0; i < family.count(); i += 1) {
            const method = bindings.overload(family, i);
            const match = operatorMethod(bindings, types, formation, method, left, right, site, reports);
            if (match !== null) {
                if (chosen !== null) {
                    return null;
                }
                chosen = match;
            }
        }
    }
    return chosen !== null && independentResult(types, chosen.result, reports, site) ? chosen : null;
}

function appliedOperatorType(
    types: mut<Types>,
    substitutions: mut<Substitutions>,
    type: TypeId,
    enclosing: Environment | null,
    scope: Environment | null,
    site: Span,
    reports: mut<Reports>,
): TypeId | null {
    const outer = enclosing === null ? type : substitutions.project(types, enclosing, type, reports, site);
    return outer === null || scope === null ? outer : substitutions.project(types, scope, outer, reports, site);
}

export function missingOperator(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    variable: TypeId,
    actual: TypeId,
    enclosing: Environment | null,
    scope: Environment | null,
    site: Span,
    reports: mut<Reports>,
): NodeId | null {
    for (let index: uint32 = 0; ; index += 1) {
        const bound = types.bounds.operatorAt(variable, index);
        if (bound === null) {
            return null;
        }
        const right = bound.right.same(variable)
            ? actual
            : appliedOperatorType(types, formation.substitutions, bound.right, enclosing, scope, site, reports);
        if (right === null) {
            return bound.requirement.site;
        }
        const found = operatorEvidence(
            bindings,
            types,
            formation,
            bound.requirement.operator,
            actual,
            right,
            site,
            reports,
        );
        if (found === null) {
            return bound.requirement.site;
        }
        const result = bound.result.same(variable)
            ? actual
            : appliedOperatorType(types, formation.substitutions, bound.result, enclosing, scope, site, reports);
        if (result === null || !found.result.same(result)) {
            return bound.requirement.site;
        }
    }
}

export class Contracts {
    private operatorClaims: List<OperatorBound>;
    private instances: PairIndex;
    private heads: PairIndex;
    private claims: List<Contract>;
    private groups: List<ClaimGroup>;
    private byType: PairIndex;

    constructor() {
        this.operatorClaims = createList<OperatorBound>();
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
        if (types.kind(receiver).same(kindVariable) && writtenAsType(bindings, claim)) {
            return this.formed(bindings, types, formation, written, reports);
        }
        const head = headOf(syntax, claim);
        const core = bindings.coreType(head);
        const operator = core === null ? null : core.operatorRequirement();
        if (operator !== null) {
            const arity = writtenCount(syntax, claim);
            let right = receiver;
            let result = receiver;
            if (arity !== 0) {
                if (arity !== 2) {
                    return reports.report(Finding.difference(issueSIG03, syntax.span(claim), null, 2, arity));
                }
                const self = selfOf(bindings, types, formation, receiver);
                const inputs = formation.constraintArguments(bindings, types, claim, self, reports);
                if (inputs === null) {
                    return !reports.stopped();
                }
                right = inputs.at(0);
                result = inputs.at(1);
            }
            const bound = new OperatorBound(new OperatorRequirement(claim, operator), receiver, right, result);
            if (types.kind(receiver).same(kindVariable)) {
                const previous = types.bounds.declareOperator(bound);
                return (
                    previous === null ||
                    previous.result.same(result) ||
                    reports.report(
                        Finding.plain(issueBIND01, syntax.span(claim), syntax.span(previous.requirement.site)),
                    )
                );
            }
            appendRow(this.operatorClaims, bound);
            return true;
        }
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
        const self = selfOf(bindings, types, formation, receiver);
        const argumentsList = formation.constraintArguments(bindings, types, claim, self, reports);
        if (argumentsList === null) {
            return !reports.stopped();
        }
        const match = new Implementation(headerOf(formation, typeSource(role).site), receiver);
        const environment = formation.substitutions.implementation(types, match, argumentsList, reports, site);
        return environment === null ? !reports.stopped() : this.add(syntax, written, environment, reports);
    }

    // The claim of a bound that is an interface only after its aliases and its equal members are gone.
    private formed(
        this: mut<Contracts>,
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        written: WrittenClaim,
        reports: mut<Reports>,
    ): boolean {
        const type = formation.formedBound(bindings, written.site);
        if (type === null || !types.kind(type).same(kindInterface)) {
            return true;
        }
        let argumentsList = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < types.argumentCount(type); slot += 1) {
            argumentsList.append(types.argument(type, slot));
        }
        const match = new Implementation(
            headerOf(formation, bindings.definition(types.nominalOwner(type))),
            written.receiver,
        );
        const syntax = bindings.syntax();
        const environment = formation.substitutions.implementation(
            types,
            match,
            argumentsList,
            reports,
            syntax.span(written.site),
        );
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

    // The shape of a type parameter: the fields of all record types in its bound.
    private shape(
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        written: WrittenClaim,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const variable = written.receiver;
        const binder = written.site;
        const self = selfOf(bindings, types, formation, variable);
        const scalars = types.scalars(variable) !== null;
        let fields = new RecordFields();
        let first: NodeId | null = null;
        for (let slot: uint32 = 0; slot < boundCount(syntax, binder); slot += 1) {
            const bound = boundAt(syntax, binder, slot);
            if (!writtenAsType(bindings, bound)) {
                continue;
            }
            const type = formation.boundType(bindings, types, bound, self, reports);
            if (reports.stopped()) {
                return false;
            }
            // `signatures/inputs/numeric-bounds` has the set already.
            if (type === null || scalars || types.kind(type).same(kindInterface)) {
                continue;
            }
            if (!types.kind(type).same(kindRecord)) {
                if (!reports.report(Finding.plain(issueKIND01, syntax.span(bound), null))) {
                    return false;
                }
                continue;
            }
            if (
                !reports.admitWork(
                    chargeConformance,
                    types.argumentCount(type) * (fields.count() + 1),
                    syntax.span(bound),
                )
            ) {
                return false;
            }
            const related = first;
            if (first === null) {
                first = bound;
            }
            if (join(types, type, fields) || related === null) {
                continue;
            }
            if (!reports.report(Finding.plain(issueBIND01, syntax.span(bound), syntax.span(related)))) {
                return false;
            }
        }
        if (fields.count() === 0) {
            return true;
        }
        const record = types.record(fields, reports, syntax.span(binder));
        if (record === null) {
            return !reports.stopped();
        }
        const parameter = types.variable(variable);
        types.bounds.declareShape(parameter.declaration, parameter.position, record);
        return true;
    }

    // The shape and the claims of a type parameter, or of an entry of `typefn<[A, B]>`.
    private bounded(
        this: mut<Contracts>,
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        written: WrittenClaim,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const binder = written.site;
        if (!this.shape(bindings, types, formation, written, reports)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < boundCount(syntax, binder); slot += 1) {
            const claim = new WrittenClaim(written.receiver, boundAt(syntax, binder, slot));
            if (!this.record(bindings, types, formation, claim, reports)) {
                return false;
            }
        }
        return true;
    }

    checkOperators(
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < rowCount(this.operatorClaims); i += 1) {
            const bound: OperatorBound = rowAt(this.operatorClaims, i);
            const site = syntax.span(bound.requirement.site);
            const evidence = operatorEvidence(
                bindings,
                types,
                formation,
                bound.requirement.operator,
                bound.left,
                bound.right,
                site,
                reports,
            );
            if (evidence === null || !evidence.result.same(bound.result)) {
                if (reports.stopped() || !reports.report(Finding.plain(issueBOUND01, site, null))) {
                    return false;
                }
            }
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
        const parameters = typeParameters(syntax, definition);
        if (parameters !== null) {
            for (let position: uint32 = 0; position < syntax.childCount(parameters); position += 1) {
                const binder = syntax.child(parameters, position);
                const variable = formation.annotations.get(binder);
                if (variable === null) {
                    throw new Error("Missing parameter declaration");
                }
                if (!this.bounded(bindings, types, formation, new WrittenClaim(variable, binder), reports)) {
                    return false;
                }
                const list = entriesOf(syntax, binder);
                const owner = types.variable(variable).declaration;
                if (list === null || !types.bounds.hasEntries(owner, position)) {
                    continue;
                }
                for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
                    const entry = types.bounds.entry(owner, position, slot);
                    const hidden = types.parameter(owner, entry);
                    if (
                        !this.bounded(
                            bindings,
                            types,
                            formation,
                            new WrittenClaim(hidden, syntax.child(list, slot)),
                            reports,
                        )
                    ) {
                        return false;
                    }
                }
            }
        }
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

    find(
        this: mut<ClaimSearch>,
        receiver: TypeId,
        actual: TypeId,
        required: Contract,
        enclosing: Environment | null,
        context: Environment | null,
    ): NodeId | null {
        let types: mut<Types> = this.types;
        let substitutions: mut<Substitutions> = this.substitutions;
        let reports: mut<Reports> = this.reports;
        const site = this.site;
        const expected = required.environment;
        const count = expected.count;
        if (!reports.admitWork(chargeConformance, count, site)) {
            return null;
        }
        let wanted = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const term = types.substitutionArgument(expected, slot);
            const outer = enclosing === null ? term : substitutions.project(types, enclosing, term, reports, site);
            if (outer === null) {
                return null;
            }
            const argument = context === null ? outer : substitutions.project(types, context, outer, reports, site);
            if (argument === null) {
                return null;
            }
            wanted.append(argument);
        }
        if (types.kind(actual).same(kindInterface)) {
            if (types.nominalOwner(actual).position !== expected.owner.position) {
                return null;
            }
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                if (types.argument(actual, slot).position !== wanted.at(slot).position) {
                    return null;
                }
            }
            return required.head;
        }
        return this.matching(receiver, actual, expected.owner, wanted, true);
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

    acceptsRestrictions(
        this: mut<ClaimSearch>,
        required: TypeId,
        candidate: TypeId,
        parent: Environment,
        rename: Environment,
    ): boolean {
        let types: mut<Types> = this.types;
        let substitutions: mut<Substitutions> = this.substitutions;
        const claims: borrow<Contracts> = this.claims;
        let reports: mut<Reports> = this.reports;
        const site = this.site;
        const candidateGroup = claims.groupIndex(candidate);
        if (candidateGroup === null) {
            return true;
        }
        const requiredGroup = claims.groupIndex(required);
        if (requiredGroup === null) {
            return false;
        }
        const added = claims.group(candidateGroup);
        const offered = claims.group(requiredGroup);
        for (let slot: uint32 = 0; slot < added.count(); slot += 1) {
            if (!reports.admitWork(chargeConformance, 1, site)) {
                return false;
            }
            const extra = claims.inGroup(added, slot).environment;
            let found = false;
            for (let position: uint32 = 0; position < offered.count(); position += 1) {
                if (!reports.admitWork(chargeConformance, 1, site)) {
                    return false;
                }
                const promise = claims.inGroup(offered, position).environment;
                if (extra.owner.position !== promise.owner.position) {
                    continue;
                }
                found = true;
                for (let index: uint32 = 0; index < promise.count; index += 1) {
                    const argument = types.substitutionArgument(promise, index);
                    const applied = substitutions.project(types, parent, argument, reports, site);
                    if (applied === null) {
                        return false;
                    }
                    const renamed = substitutions.project(types, rename, applied, reports, site);
                    if (renamed === null) {
                        return false;
                    }
                    if (renamed.position !== types.substitutionArgument(extra, index).position) {
                        found = false;
                        break;
                    }
                }
                if (found) {
                    break;
                }
            }
            if (!found) {
                return false;
            }
        }
        return true;
    }
}
