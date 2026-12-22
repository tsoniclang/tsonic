import type { ThreadCapability } from "../model/core.js";
import type { Span } from "../model/span.js";
import { supportsThread, type ThreadUse } from "./threads.js";
import { checkExternal, ExternalBindings } from "./external.js";
import { resultBinding } from "./origins.js";
import type { ResultMode, ResultBindingId } from "../types/origins.js";
import { typeOrder } from "../binding/type-order.js";
import type { Bindings, StaticInput } from "../binding/scopes.js";
import { DeclarationId, type NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../platform/core.js";
import { createList, popRow, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { type PassingMode, type Environment, type ParameterList, mutablePassing, ownedPassing, type TypeList, Types } from "../types/formation.js";
import { inputPosition, type SubstitutionMark, type Substitutions, type ValuePosition } from "../types/substitution.js";
import { type HeaderId, HeaderInputs } from "./inputs.js";
import { checkInterfaces, checkMember, Conformance } from "./interfaces.js";
import { checkApplications, type Contract, Contracts, findClaim, matchingClaim } from "./contracts.js";
import { checkCapabilities, declareCapabilities, type Claim } from "./capabilities.js";
import { Storage } from "./storage.js";
import { type Annotations, type BodyAnnotation, SignatureFormation } from "./annotations.js";

export class HeaderMark implements ImplicitlyCopyable {
    readonly obligations: SubstitutionMark;
    readonly annotations: uint32;

    readonly threadUses: uint32;

    constructor(formation: SignatureFormation, uses: uint32) {
        this.threadUses = uses;
        this.obligations = formation.substitutions.mark();
        this.annotations = formation.mark();
    }
}

class SignatureState {
    private pending: SignatureFormation | null;
    private closed: Annotations | null;

    constructor(nodes: uint32) {
        this.pending = new SignatureFormation(nodes);
        this.closed = null;
    }

    formation(): borrow<SignatureFormation> {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending;
    }

    edit(this: mut<SignatureState>): mut<SignatureFormation> {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending;
    }

    decisions(): borrow<Annotations> {
        if (this.pending !== null) return this.pending.annotations;
        if (this.closed === null) throw new Error("Missing signature decisions");
        return this.closed;
    }

    close(this: mut<SignatureState>): void {
        if (this.pending === null) throw new Error("Signature formation already closed");
        this.closed = this.pending.annotations;
        this.pending = null;
    }
}

export class Headers {
    private pendingStorage: Storage | null;
    private components: PairIndex;
    private table: Types;
    private signatures: SignatureState;
    contracts: Contracts;
    private conformance: Conformance;
    inputs: HeaderInputs;
    threadUses: List<ThreadUse>;
    external: ExternalBindings;
    private claims: List<Claim> | null;
    private domains: Uint32Vector;
    private hooks: PairIndex;
    private hasHooks: boolean;

    protectsReceivers(): boolean { return this.hasHooks; }

    dropHook(classId: DeclarationId): DeclarationId | null {
        const hook = this.hooks.lookup(classId.index(), 0);
        return hook === null ? null : new DeclarationId(hook);
    }

    requiresFinish(classId: DeclarationId): boolean { return this.hooks.lookup(classId.index(), 1) !== null; }

    private hook(this: mut<Headers>, bindings: Bindings, method: DeclarationId, reports: mut<Reports>): boolean {
        const role = bindings.decorator(method);
        if (role === null) return true;
        const parent = bindings.parent(method);
        const syntax = bindings.syntax();
        const definition = bindings.definition(method);
        const decorator = syntax.decorator(definition);
        if (parent === null || decorator === null || role.kind === "ReferenceDecorator") throw new Error("Invalid resource method");
        const drop = role.kind === "DropDecorator";
        const index = parent.index();
        const existing = this.hooks.lookup(index, drop ? 1 : 0);
        const duplicate = this.hooks.insert(index, drop ? 0 : 1, method.index());
        const conflict = existing ?? (drop ? duplicate : null);
        if (conflict !== null || bindings.decorator(parent) !== null
            || syntax.typeParameterCount(definition) !== 0 || syntax.parameterCount(definition) !== 0
            || !this.receiverAccess(syntax, method).same(drop ? mutablePassing : ownedPassing) || this.table.kind(this.resultType(syntax, method)) !== "Void") {
            const related = conflict === null ? bindings.nameNode(parent) : syntax.definition(conflict);
            return reports.report(Finding.release(drop ? "DROP01" : "FINISH01", syntax.span(decorator), syntax.span(related)));
        }
        return true;
    }

    constructor(syntax: Syntax) {
        this.contracts = new Contracts();
        this.conformance = new Conformance();
        this.inputs = new HeaderInputs();
        this.threadUses = createList<ThreadUse>();
        this.external = new ExternalBindings();
        this.claims = null;
        this.hooks = new PairIndex();
        this.hasHooks = false;
        this.pendingStorage = new Storage();
        this.components = new PairIndex();
        this.domains = new Uint32Vector(syntax.definitionCount());
        this.signatures = new SignatureState(syntax.count());
        this.table = new Types();
        for (let index: uint32 = 0; index < syntax.definitionCount(); index += 1) this.domains.append(index);
    }

    formation(): borrow<SignatureFormation> { return this.signatures.formation(); }
    editFormation(this: mut<Headers>): mut<SignatureFormation> { return this.signatures.edit(); }

    resumeAnnotation(this: mut<Headers>, bindings: Bindings, range: BodyAnnotation, reports: mut<Reports>): boolean {
        return this.signatures.edit().resume(bindings.syntax(), bindings, this.table, range, reports);
    }

    checkWitness(this: mut<Headers>, bindings: Bindings, claim: Contract, member: DeclarationId, reports: mut<Reports>): boolean {
        return checkMember(bindings.syntax(), bindings, this.table, this.signatures.edit(), this.contracts, claim, member, this.conformance, reports)
            && this.conformance.answered(claim.head, member, this.table.kind(claim.receiver) === "Nominal");
    }

    resolveClaim(this: mut<Headers>, substitutions: mut<Substitutions>, receiver: TypeId, actual: TypeId, required: Contract,
        enclosing: Environment | null, context: Environment, reports: mut<Reports>, site: Span): NodeId | null {
        return findClaim(this.table, substitutions, this.contracts, receiver, actual, required, enclosing, context, reports, site);
    }

    directClaim(this: mut<Headers>, substitutions: mut<Substitutions>, receiver: TypeId, actual: TypeId, owner: DeclarationId,
        argumentsList: TypeList, reports: mut<Reports>, site: Span): NodeId | null {
        return matchingClaim(this.table, substitutions, this.contracts, receiver, actual, owner, argumentsList, false, reports, site);
    }

    requirement(owner: DeclarationId, slot: uint32): ValuePosition | null {
        return this.formation().substitutions.requirement(owner, slot);
    }

    requireInput(this: mut<Headers>, type: TypeId, reports: mut<Reports>, site: Span): boolean {
        return this.signatures.edit().substitutions.requirements().value(this.table, type, inputPosition, reports, site);
    }

    forwardRequirement(this: mut<Headers>, owner: DeclarationId, slot: uint32, actual: TypeId, site: Span): void {
        this.signatures.edit().substitutions.requirements().forward(this.table, owner, slot, actual, site);
    }

    mark(): HeaderMark { return new HeaderMark(this.formation(), rowCount(this.threadUses)); }

    rewind(this: mut<Headers>, mark: HeaderMark): void {
        while (rowCount(this.threadUses) > mark.threadUses) popRow(this.threadUses);
        let formation = this.editFormation();
        formation.substitutions.rewind(mark.obligations);
        formation.rewind(mark.annotations);
    }

    declare(this: mut<Headers>, bindings: Bindings, order: Uint32Vector, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            const definition = bindings.definition(id);
            if (syntax.kind(definition) === "ExternalFunction" && !this.external.bind(syntax, definition, reports)) return false;
            if (syntax.kind(definition) === "Field") {
                this.signatures.edit().annotations.loans.authorize(syntax, bindings, syntax.fieldType(definition), true);
            }
            this.signatures.edit().binders(syntax, definition, id, this.table);
            if (syntax.kind(definition) === "Class" || syntax.kind(definition) === "Interface") {
                if (!this.signatures.edit().declareAggregate(syntax, bindings, definition, id, this.table, reports)) return false;
            }
        }
        if (!this.external.advance(syntax, syntax.fileCount(), reports)) return false;
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const id = bindings.declarationAt(order.at(position));
            if (!this.inputs.domains(syntax, bindings, id, reports)) return false;
            if (!this.inputs.waitsForDomain(id) && !this.signatures.edit().declareKinds(syntax, bindings, id, this.table, reports)) return false;
            if (syntax.kind(bindings.definition(id)) !== "TypeAlias") continue;
            if (!this.inputs.declaration(syntax, bindings, id, reports)) return false;
            if (!this.inputs.pending(id) && !this.form(bindings, id, reports)) return false;
        }
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            if (syntax.kind(bindings.definition(id)) === "TypeAlias") continue;
            if (!this.inputs.declaration(syntax, bindings, id, reports)) return false;
            if (!this.inputs.pending(id) && !this.form(bindings, id, reports)) return false;
        }
        if (!this.collect(bindings, reports)) return false;
        if (this.inputs.count() === 0 && !this.complete(bindings, reports)) return false;
        return true;
    }

    private form(this: mut<Headers>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const kind = syntax.kind(bindings.definition(id));
        if (kind !== "Class" && kind !== "Interface") {
            const signature = this.signatures.edit().header(syntax, bindings, id, this.table, reports);
            if (signature !== null && kind === "Method" && !this.hook(bindings, id, reports)) return false;
            if (signature !== null && kind === "ExternalFunction") {
                const definition = bindings.definition(id);
                const position = this.external.lookup(definition);
                if (position !== null) {
                    const contract = syntax.external(position);
                    return checkExternal(syntax, definition, this.table, signature, contract, reports);
                }
            }
        }
        return !reports.stopped();
    }

    private collectContracts(this: mut<Headers>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        return this.contracts.collect(bindings.syntax(), bindings, this.table, this.signatures.edit(), id.index(), reports);
    }

    resume(this: mut<Headers>, bindings: Bindings, key: HeaderId, reports: mut<Reports>): boolean {
        const task = this.inputs.task(key);
        const id = task.declaration;
        if (task.domain) return this.signatures.edit().declareKinds(bindings.syntax(), bindings, id, this.table, reports);
        return this.form(bindings, id, reports) && this.collectContracts(bindings, id, reports);
    }

    private collect(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        this.claims = declareCapabilities(syntax, bindings, this.table, reports);
        if (this.claims === null) return false;
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            if (syntax.kind(bindings.definition(id)) === "Method" && bindings.decorator(id) !== null) this.hasHooks = true;
            if (!this.inputs.pending(id) && !this.collectContracts(bindings, id, reports)) return false;
        }
        return true;
    }

    complete(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        if (this.claims === null || this.pendingStorage === null) throw new Error("Invalid header completion");
        let formation = this.signatures.edit();
        const valid = checkOverloads(syntax, bindings, this.table, formation, this.domains, reports)
            && checkInterfaces(syntax, bindings, this.table, formation, this.contracts, this.conformance, reports)
            && this.pendingStorage.declare(syntax, bindings, this.table, formation.annotations, reports)
            && checkCapabilities(syntax, bindings, this.table, formation.annotations, this.claims, reports)
            && formation.substitutions.requirements().finishRequirements(this.table, reports);
        this.claims = null;
        return valid;
    }

    finishDomains(this: mut<Headers>, syntax: Syntax, reports: mut<Reports>): boolean {
        let formation = this.signatures.edit();
        this.inputs.finish();
        if (!checkApplications(syntax, this.table, formation, this.contracts, this.threadUses, reports)) return false;
        let values = formation.substitutions.requirements();
        if (!values.finishRequirements(this.table, reports)
            || !this.conformance.checkDomains(syntax, this.table, values, this.contracts, reports)) return false;
        this.signatures.close();
        return true;
    }

    finishStorage(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        if (this.pendingStorage === null) throw new Error("Storage already closed");
        if (!reports.hasErrors() && !this.pendingStorage.components(bindings, this.table,
            this.signatures.decisions(), this.components, reports)) return false;
        const valid = this.pendingStorage.close(bindings.syntax(), bindings, this.table, this.signatures.decisions(), reports);
        this.pendingStorage = null;
        return valid;
    }

    component(bindings: Bindings, type: TypeId, field: DeclarationId): TypeId | null {
        if (this.table.argumentCount(type) === 0) return this.typeAt(bindings.definition(field));
        const index = this.components.lookup(type.index(), field.index());
        return index === null ? null : new TypeId(index);
    }

    count(): uint32 { return this.domains.count(); }
    types(): borrow<Types> { return this.table; }
    editTypes(this: mut<Headers>): mut<Types> { return this.table; }
    resolved(syntax: Syntax, id: DeclarationId): boolean { return this.signatures.decisions().get(syntax.definition(id.index())) !== null; }

    implementation(head: NodeId, requirement: DeclarationId): DeclarationId | null {
        return this.conformance.implementation(head, requirement);
    }

    requirementType(head: NodeId, member: DeclarationId): TypeId | null {
        return this.conformance.requirement(head, member);
    }

    declaredType(syntax: Syntax, id: DeclarationId): TypeId {
        const definition = syntax.definition(id.index());
        const type = syntax.kind(definition) === "Interface" ? this.signatures.decisions().interfaceType(id) : this.signatures.decisions().get(definition);
        if (type === null) throw new Error("No declared value type");
        return type;
    }

    inferConstant(this: mut<Headers>, syntax: Syntax, id: DeclarationId, type: TypeId): void {
        const node = syntax.definition(id.index());
        if (syntax.kind(node) !== "ModuleConstant" || syntax.localType(node) !== null
            || this.resolved(syntax, id)) throw new Error("Not an inferred constant header");
        let formation = this.signatures.edit();
        formation.annotations.assign(node, type);
        formation.annotations.assign(syntax.definitionName(node), type);
    }

    callableType(syntax: Syntax, id: DeclarationId): TypeId {
        const kind = syntax.kind(syntax.definition(id.index()));
        if (kind !== "Requirement" && kind !== "Method" && kind !== "StaticMethod" && kind !== "Function" && kind !== "ExternalFunction" && kind !== "Constructor") throw new Error("Not a function");
        return this.declaredType(syntax, id);
    }

    receiverAccess(syntax: Syntax, id: DeclarationId): PassingMode {
        return this.signatures.decisions().receiverAccess(syntax, syntax.definition(id.index()));
    }

    resultType(syntax: Syntax, id: DeclarationId): TypeId { return this.table.resultType(this.callableType(syntax, id)); }

    permitsThread(this: mut<Headers>, syntax: Syntax, type: TypeId, requirement: ThreadCapability, reports: mut<Reports>, site: Span): boolean {
        return supportsThread(syntax, this.table, this.signatures.decisions(), type, requirement, this.threadUses, reports, site);
    }

    private signatureResult(syntax: Syntax, id: DeclarationId, signature: TypeId): TypeId | null {
        const result = this.table.resultType(signature);
        const modifier = syntax.functionModifier(syntax.definition(id.index()));
        if (modifier === null) return result;
        return modifier.generator ? null : this.table.argument(result, 0);
    }

    declaredBodyResult(this: mut<Headers>, syntax: Syntax, id: DeclarationId): TypeId {
        const signature = this.callableType(syntax, id);
        return this.bodyResult(syntax, id, signature);
    }

    bodyResult(this: mut<Headers>, syntax: Syntax, id: DeclarationId, signature: TypeId): TypeId {
        return this.signatureResult(syntax, id, signature) ?? this.table.primitive("Void");
    }

    matchesBodyResult(syntax: Syntax, id: DeclarationId, signature: TypeId, actual: TypeId): boolean {
        const result = this.signatureResult(syntax, id, signature);
        return result === null ? this.table.kind(actual) === "Void" : result.index() === actual.index();
    }

    annotation(syntax: Syntax, id: DeclarationId): NodeId { return syntax.result(syntax.definition(id.index())); }

    sameDomain(left: DeclarationId, right: DeclarationId): boolean {
        return this.domains.at(left.index()) === this.domains.at(right.index());
    }

    inputDomain(this: mut<Headers>, input: StaticInput): TypeId | null {
        return this.signatures.decisions().inputDomain(this.table, input);
    }

    matchesInputDomain(input: StaticInput, domain: TypeId): boolean {
        return this.signatures.decisions().matchesInputDomain(this.table, input, domain);
    }

    arrowOrigins(this: mut<Headers>, bindings: Bindings, arrow: NodeId, parameters: ParameterList, result: TypeId, reports: mut<Reports>): ResultBindingId | null {
        return resultBinding(bindings.syntax(), bindings, this.table, this.signatures.decisions().loans, arrow, null, parameters, result, null, reports);
    }

    loanAccess(bindings: Bindings, annotation: NodeId): ResultMode {
        return this.signatures.decisions().loans.access(bindings.syntax(), bindings, annotation);
    }

    typeAt(node: NodeId): TypeId | null { return this.signatures.decisions().get(node); }

    parameterAccess(syntax: Syntax, parameter: NodeId): PassingMode { return this.signatures.decisions().access(syntax, parameter); }
}

function validSlot(syntax: Syntax, bindings: Bindings, types: Types, method: DeclarationId,
    signature: TypeId, reports: mut<Reports>): boolean {
    const definition = bindings.definition(method);
    const owner = bindings.parent(method);
    if (owner === null) throw new Error("Operator outside a class");
    const name = syntax.span(bindings.nameNode(method));
    const containing = syntax.span(bindings.nameNode(owner));
    if (syntax.restricted(definition) || types.parameterCount(signature) !== 2 || types.hasNonReadInput(signature)) {
        return reports.report(Finding.operator("OP02", name, containing));
    }
    for (let slot: uint32 = 0; slot < 2; slot += 1) {
        const type = types.parameterType(signature, slot);
        if (types.kind(type) === "Nominal" && types.nominalOwner(type).index() === owner.index()) return true;
    }
    return reports.report(Finding.operator("OP03", name, containing));
}

export function resolveHeaders(bindings: Bindings, reports: mut<Reports>): Headers | null {
    if (reports.stopped()) return null;
    const syntax = bindings.syntax();
    if (!syntax.admitPass("headers", reports)) return null;
    const order = typeOrder(syntax, bindings, reports);
    if (order === null) return null;
    let headers = new Headers(syntax);
    if (!headers.declare(bindings, order, reports)) return null;
    return headers;
}

function checkOverloads(syntax: Syntax, bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
    domains: mut<Uint32Vector>, reports: mut<Reports>): boolean {
    let families = new PairIndex();
    let signatures = new PairIndex();
    let operators = new PairIndex();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        const kind = syntax.kind(definition);
        const operator = kind === "StaticMethod" ? bindings.operatorMethod(id) : null;
        if (kind !== "Function" && kind !== "ExternalFunction" && operator === null) continue;
        const callable = formation.annotations.get(definition);
        if (callable === null) continue;
        const name = bindings.nameNode(id);
        const arity = syntax.typeParameterCount(definition);
        if (operator !== null && !validSlot(syntax, bindings, types, id, callable, reports)) return false;
        const shape = formation.kinds.shape(id);
        const prior = operator === null ? families.insert(syntax.nameId(name).index(), shape, position)
            : operators.insert(operator.family.first.index(), shape, position);
        const group = prior ?? position;
        const domain = formation.substitutions.renamedDomain(types, id, callable, bindings.declarationAt(group),
            arity, reports, syntax.span(name));
        if (domain === null) return false;
        const previous = signatures.insert(group, domain, position);
        if (previous !== null) {
            domains.replace(position, previous);
            const first = bindings.nameNode(bindings.declarationAt(previous));
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
        }
    }
    return true;
}
