import { unreachable, type ThreadCapability } from "../model/core.js";
import type { Span } from "../model/span.js";
import { supportsThread, type ThreadUse } from "./threads.js";
import { checkExternal, ExternalBindings } from "./external.js";
import { resultBinding } from "./origins.js";
import type { ResultAccess, ResultBindingId } from "../types/origins.js";
import { typeOrder } from "../binding/type-order.js";
import type { Bindings, StaticInput } from "../binding/scopes.js";
import { DeclarationId, type NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../platform/core.js";
import { createList, popRow, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { type ArgumentAccess, type Environment, type ParameterList, type ReceiverAccess, type TypeList, Types } from "../types/formation.js";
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

export class Headers {
    private pendingStorage: Storage | null;
    private table: Types;
    private readonly syntax: Syntax;
    private pending: SignatureFormation | null;
    private closed: Annotations | null;
    contracts: Contracts;
    conformance: Conformance;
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
        const syntax = this.syntax;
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
            || this.receiverAccess(method) !== (drop ? "Mut" : "Owned") || this.table.kind(this.resultType(method)) !== "Void") {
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
        this.domains = new Uint32Vector(syntax.definitionCount());
        this.pending = new SignatureFormation(syntax.count());
        this.closed = null;
        this.table = new Types();
        this.syntax = syntax;
        for (let index: uint32 = 0; index < syntax.definitionCount(); index += 1) this.domains.append(index);
    }

    private decisions(): borrow<Annotations> {
        if (this.pending !== null) return this.pending.annotations;
        if (this.closed === null) throw new Error("Missing signature decisions");
        return this.closed;
    }

    formation(): borrow<SignatureFormation> {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending;
    }

    editFormation(this: mut<Headers>): mut<SignatureFormation> {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending;
    }

    resumeAnnotation(this: mut<Headers>, bindings: Bindings, range: BodyAnnotation, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending.resume(this.syntax, bindings, this.table, range, reports);
    }

    checkWitness(this: mut<Headers>, bindings: Bindings, claim: Contract, member: DeclarationId, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return checkMember(this.syntax, bindings, this.table, this.pending, this.contracts, claim, member, this.conformance, reports);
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
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending.substitutions.requirements().value(this.table, type, inputPosition, reports, site);
    }

    forwardRequirement(this: mut<Headers>, owner: DeclarationId, slot: uint32, actual: TypeId, site: Span): void {
        if (this.pending === null) throw new Error("Signature formation already closed");
        this.pending.substitutions.requirements().forward(this.table, owner, slot, actual, site);
    }

    mark(): HeaderMark { return new HeaderMark(this.formation(), rowCount(this.threadUses)); }

    rewind(this: mut<Headers>, mark: HeaderMark): void {
        while (rowCount(this.threadUses) > mark.threadUses) popRow(this.threadUses);
        let formation = this.editFormation();
        formation.substitutions.rewind(mark.obligations);
        formation.rewind(mark.annotations);
    }

    declare(this: mut<Headers>, bindings: Bindings, order: Uint32Vector, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const syntax = this.syntax;
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            const definition = bindings.definition(id);
            if (syntax.kind(definition) === "ExternalFunction" && !this.external.bind(syntax, definition, reports)) return false;
            if (syntax.kind(definition) === "Field") {
                this.pending.annotations.loans.authorize(syntax, bindings, syntax.fieldType(definition), true);
            }
            this.pending.binders(syntax, definition, id, this.table);
            if (syntax.kind(definition) === "Class" || syntax.kind(definition) === "Interface") {
                if (!this.pending.declareAggregate(syntax, bindings, definition, id, this.table, reports)) return false;
            }
        }
        if (!this.external.advance(syntax, syntax.fileCount(), reports)) return false;
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const id = bindings.declarationAt(order.at(position));
            if (!this.inputs.domains(syntax, bindings, id, reports)) return false;
            if (!this.inputs.waitsForDomain(id) && !this.pending.declareKinds(syntax, bindings, id, this.table, reports)) return false;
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
        const kind = this.syntax.kind(bindings.definition(id));
        if (kind !== "Class" && kind !== "Interface") {
            if (this.pending === null) throw new Error("Signature formation already closed");
            const signature = this.pending.header(this.syntax, bindings, id, this.table, reports);
            if (signature !== null && kind === "Method" && !this.hook(bindings, id, reports)) return false;
            if (signature !== null && kind === "ExternalFunction") {
                const definition = bindings.definition(id);
                const position = this.external.position(definition);
                if (position !== null) {
                    const contract = this.external.at(this.syntax, definition, position);
                    return checkExternal(this.syntax, definition, this.table, signature, contract, reports);
                }
            }
        }
        return !reports.stopped();
    }

    private collectContracts(this: mut<Headers>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.contracts.collect(this.syntax, bindings, this.table, this.pending, id.index(), reports);
    }

    resume(this: mut<Headers>, bindings: Bindings, key: HeaderId, reports: mut<Reports>): boolean {
        const task = this.inputs.task(key);
        const id = task.declaration;
        if (this.pending === null) throw new Error("Signature formation already closed");
        if (task.domain) return this.pending.declareKinds(this.syntax, bindings, id, this.table, reports);
        return this.form(bindings, id, reports) && this.collectContracts(bindings, id, reports);
    }

    private collect(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        this.claims = declareCapabilities(this.syntax, bindings, this.table, reports);
        if (this.claims === null) return false;
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            if (this.syntax.kind(bindings.definition(id)) === "Method" && bindings.decorator(id) !== null) this.hasHooks = true;
            if (!this.inputs.pending(id) && !this.collectContracts(bindings, id, reports)) return false;
        }
        return true;
    }

    complete(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        const claims = this.claims;
        if (claims === null || this.pendingStorage === null) throw new Error("Invalid header completion");
        this.claims = null;
        if (this.pending === null) throw new Error("Signature formation already closed");
        return checkOverloads(this.syntax, bindings, this.table, this.pending, this.domains, reports)
            && checkInterfaces(this.syntax, bindings, this.table, this.pending, this.contracts, this.conformance, reports)
            && this.pendingStorage.declare(this.syntax, bindings, this.table, this.pending.annotations, reports)
            && checkCapabilities(this.syntax, bindings, this.table, this.pending.annotations, claims, reports)
            && this.pending.substitutions.requirements().finishRequirements(this.table, reports);
    }

    finishDomains(this: mut<Headers>, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        let formation = this.pending;
        this.pending = null;
        this.inputs.finish();
        if (!checkApplications(this.syntax, this.table, formation, this.contracts, this.threadUses, reports)) return false;
        let values = formation.substitutions.requirements();
        if (!values.finishRequirements(this.table, reports)
            || !this.conformance.checkDomains(this.syntax, this.table, values, this.contracts, reports)) return false;
        this.closed = formation.annotations;
        return true;
    }

    finishStorage(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        if (this.pendingStorage === null) throw new Error("Storage already closed");
        let storage = this.pendingStorage;
        this.pendingStorage = null;
        return storage.close(this.syntax, bindings, this.table, this.decisions(), reports);
    }

    count(): uint32 { return this.syntax.definitionCount(); }
    types(): borrow<Types> { return this.table; }
    editTypes(this: mut<Headers>): mut<Types> { return this.table; }
    resolved(id: DeclarationId): boolean { return this.decisions().get(this.syntax.definition(id.index())) !== null; }

    implementation(head: NodeId, requirement: DeclarationId): uint32 | null {
        return this.conformance.implementations.lookup(head.index(), requirement.index());
    }

    declaredType(id: DeclarationId): TypeId {
        const definition = this.syntax.definition(id.index());
        const type = this.syntax.kind(definition) === "Interface" ? this.decisions().interfaceType(id) : this.decisions().get(definition);
        if (type === null) throw new Error("No declared value type");
        return type;
    }

    inferConstant(this: mut<Headers>, id: DeclarationId, type: TypeId): void {
        const node = this.syntax.definition(id.index());
        if (this.pending === null || this.syntax.kind(node) !== "ModuleConstant" || this.syntax.localType(node) !== null
            || this.resolved(id)) throw new Error("Not an inferred constant header");
        this.pending.annotations.assign(node, type);
        this.pending.annotations.assign(this.syntax.definitionName(node), type);
    }

    callableType(id: DeclarationId): TypeId {
        const kind = this.syntax.kind(this.syntax.definition(id.index()));
        if (kind !== "Requirement" && kind !== "Method" && kind !== "StaticMethod" && kind !== "Function" && kind !== "ExternalFunction" && kind !== "Constructor") throw new Error("Not a function");
        return this.declaredType(id);
    }

    receiverAccess(id: DeclarationId): ReceiverAccess {
        return this.decisions().receiverAccess(this.syntax, this.syntax.definition(id.index()));
    }

    resultType(id: DeclarationId): TypeId { return this.table.resultType(this.callableType(id)); }

    permitsThread(this: mut<Headers>, type: TypeId, requirement: ThreadCapability, reports: mut<Reports>, site: Span): boolean {
        return supportsThread(this.syntax, this.table, this.decisions(), type, requirement, this.threadUses, reports, site);
    }

    private signatureResult(id: DeclarationId, signature: TypeId): TypeId | null {
        const result = this.table.resultType(signature);
        const kind = this.syntax.functionKind(this.syntax.definition(id.index()));
        if (kind === "Async") return this.table.argument(result, 0);
        if (kind === "Generator") return null;
        if (kind === "Ordinary") return result;
        return unreachable(kind);
    }

    declaredBodyResult(this: mut<Headers>, id: DeclarationId): TypeId {
        const signature = this.callableType(id);
        return this.bodyResult(id, signature);
    }

    bodyResult(this: mut<Headers>, id: DeclarationId, signature: TypeId): TypeId {
        return this.signatureResult(id, signature) ?? this.table.primitive("Void");
    }

    matchesBodyResult(id: DeclarationId, signature: TypeId, actual: TypeId): boolean {
        const result = this.signatureResult(id, signature);
        return result === null ? this.table.kind(actual) === "Void" : result.index() === actual.index();
    }

    annotation(id: DeclarationId): NodeId { return this.syntax.result(this.syntax.definition(id.index())); }

    sameDomain(left: DeclarationId, right: DeclarationId): boolean {
        return this.domains.at(left.index()) === this.domains.at(right.index());
    }

    inputDomain(this: mut<Headers>, input: StaticInput): TypeId | null {
        return this.decisions().inputDomain(this.table, input);
    }

    matchesInputDomain(input: StaticInput, domain: TypeId): boolean {
        return this.decisions().matchesInputDomain(this.table, input, domain);
    }

    arrowOrigins(this: mut<Headers>, bindings: Bindings, arrow: NodeId, parameters: ParameterList, result: TypeId, reports: mut<Reports>): ResultBindingId | null {
        return resultBinding(this.syntax, bindings, this.table, this.decisions().loans, arrow, null, parameters, result, null, reports);
    }

    loanAccess(bindings: Bindings, annotation: NodeId): ResultAccess {
        return this.decisions().loans.access(this.syntax, bindings, annotation);
    }

    typeAt(node: NodeId): TypeId | null { return this.decisions().get(node); }

    parameterAccess(parameter: NodeId): ArgumentAccess { return this.decisions().access(this.syntax, parameter); }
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

export function resolveHeaders(syntax: Syntax, bindings: Bindings, reports: mut<Reports>): Headers | null {
    if (reports.stopped()) return null;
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
