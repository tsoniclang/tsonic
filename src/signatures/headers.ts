import { routineRequirement, routineMethod, routineExternalFunction, contractInterface } from "../syntax/declaration-roles.js";
import { is, move, Error, type origins, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../platform/core.js";
import { AliasHeader, CallableHeader, ClassHeader, ConstantHeader, Declarations, FieldHeader, Headers,
    InterfaceHeader, type Header } from "./publication.js";
import { definitionName, type DeclarationList, type DeclarationId } from "../names/declaration.js";
import { Contract as Aggregate, Constructor, TypeAlias, ModuleConstant, Routine, Field } from "../syntax/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import { checkOverloads } from "./overloads.js";
import { StaticValue, type TypeId, type TypeRow, type PassingMode, type ParameterList, mutablePassing,
    ownedPassing } from "../types/type-rows.js";
import { Id } from "../base/id.js";
import { chargeDependency, chargeHeaders } from "../diagnostics/dimensions.js";
import { issueKIND03, issueDROP01, issueFINISH01 } from "../diagnostics/codes.js";
import { kindNominal, kindVoid } from "../types/domains.js";
import type { ThreadCapability } from "../names/standard.js";
import type { Span } from "../source/span.js";
import { ThreadBounds, type ThreadUse } from "./threads.js";
import { ExternalBindings } from "./external.js";
import { declareLayouts } from "./origin-paths.js";
import { CallableOrigins, resultBinding } from "./origins.js";
import type { ResultMode, ResultBindingId } from "../types/origins.js";
import { typeOrder } from "../names/type-order.js";
import type { Bindings } from "../names/scopes.js";
import type { StaticInput } from "../names/symbol.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { createList, popRow, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Types } from "../types/formation.js";
import { inputPosition, type SubstitutionMark, type ValuePosition } from "../types/requirements.js";
import { BinderDomain, ConstantAnswer, Failed, Finished, HeaderInputs, NeedConstant, NeedHeader, Refused,
    type HeaderId, type HeaderState, type HeaderTask, type Pending, type PrerequisiteAnswer, ownerOf } from "./inputs.js";
import { Witnesses, Conformance } from "./interfaces.js";
import { Applications } from "./applications.js";
import { type Contract, Contracts } from "./contracts.js";
import { checkCapabilities, declareCapabilities, type Claim } from "./capabilities.js";
import { Storage } from "./storage.js";
import type { BodyAnnotation } from "./requests.js";
import { SignatureFormation } from "./annotations.js";

export class HeaderMark implements ImplicitlyCopyable {
    readonly obligations: SubstitutionMark;
    readonly annotations: uint32;

    readonly threadUses: uint32;

    constructor(formation: mut<SignatureFormation>, uses: uint32) {
        this.threadUses = uses;
        this.obligations = formation.editWork().substitutions.mark();
        this.annotations = formation.mark();
    }
}

export class HeaderTasks {
    private pendingStorage: Storage | null;
    private rows: Declarations;
    private table: Types;
    private signatures: SignatureFormation;
    contracts: Contracts;
    private conformance: Conformance;
    private inputs: HeaderInputs;
    threadUses: List<ThreadUse>;
    external: ExternalBindings;
    private claims: List<Claim> | null;
    private domains: Uint32Vector;
    private hasHooks: boolean;

    protectsReceivers(): boolean { return this.hasHooks; }

    at(id: DeclarationId): Header | null { return this.rows.at(id); }
    dropHook(id: DeclarationId): DeclarationId | null { return this.rows.dropHook(id); }
    requiresFinish(id: DeclarationId): boolean { return this.rows.requiresFinish(id); }

    private hook(this: mut<HeaderTasks>, bindings: Bindings, method: DeclarationId, reports: mut<Reports>): boolean {
        const role = bindings.decorator(method);
        if (role === null) return true;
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
        const existing = this.rows.hooks.lookup(index, drop ? 1 : 0);
        const duplicate = this.rows.hooks.insert(index, drop ? 0 : 1, method.position);
        const conflict = existing ?? (drop ? duplicate : null);
        if (conflict !== null || bindings.decorator(parent) !== null
            || typeParameterCount(syntax, definition) !== 0 || routine.parameters.inputs.count !== 0
            || !this.receiverAccess(syntax, method).same(drop ? mutablePassing : ownedPassing) || !this.table.kind(this.resultType(syntax, method)).same(kindVoid)) {
            const related = conflict === null ? bindings.nameNode(parent) : syntax.definition(conflict);
            return reports.report(Finding.plain(drop ? issueDROP01 : issueFINISH01,
                syntax.span(decorator), syntax.span(related)));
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
        this.hasHooks = false;
        this.pendingStorage = new Storage();
        this.rows = new Declarations(syntax.definitionCount());
        this.domains = new Uint32Vector(syntax.definitionCount());
        this.signatures = new SignatureFormation(syntax.count());
        this.table = new Types();
        for (let index: uint32 = 0; index < syntax.definitionCount(); index += 1) this.domains.append(index);
    }

    formation(): borrow<SignatureFormation> { return this.signatures; }
    editFormation(this: mut<HeaderTasks>): mut<SignatureFormation> {
        this.signatures.requireOpen();
        return this.signatures;
    }

    resumeAnnotation(this: mut<HeaderTasks>, bindings: Bindings, range: BodyAnnotation, reports: mut<Reports>): boolean {
        return this.signatures.resume(bindings, this.table, range, reports);
    }

    checkWitness(this: mut<HeaderTasks>, bindings: Bindings, claim: Contract, member: DeclarationId, reports: mut<Reports>): boolean {
        let witnesses = new Witnesses(bindings, this.contracts, this.conformance);
        return witnesses.member(this.table, this.signatures, claim, member, reports)
            && this.conformance.answered(claim.head, member, this.table.kind(claim.receiver).same(kindNominal));
    }

    requirement(owner: DeclarationId, slot: uint32): ValuePosition | null {
        return this.formation().work().substitutions.requirement(owner, slot);
    }

    requireInput(this: mut<HeaderTasks>, type: TypeId, reports: mut<Reports>, site: Span): boolean {
        return this.signatures.editWork().substitutions.requirements().value(this.table, type, inputPosition, reports, site);
    }

    forwardRequirement(this: mut<HeaderTasks>, owner: DeclarationId, slot: uint32, actual: TypeId, site: Span): void {
        this.signatures.editWork().substitutions.requirements().forward(this.table, owner, slot, actual, site);
    }

    mark(this: mut<HeaderTasks>): HeaderMark {
        const uses = rowCount(this.threadUses);
        return new HeaderMark(this.editFormation(), uses);
    }

    rewind(this: mut<HeaderTasks>, mark: HeaderMark): void {
        while (rowCount(this.threadUses) > mark.threadUses) popRow(this.threadUses);
        let formation = this.editFormation();
        formation.editWork().substitutions.rewind(mark.obligations);
        formation.rewind(mark.annotations);
    }

    declare(this: mut<HeaderTasks>, bindings: Bindings, order: DeclarationList, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            const definition = bindings.definition(id);
            const data = syntax.production(definition);
            if (is<Routine>(data) && data.modifiers.role.same(routineExternalFunction)
                && !this.external.bind(syntax, definition, reports)) return false;
            if (is<Field>(data)) {
                this.signatures.annotations.loans.authorize(syntax, bindings, data.annotation.of(definition), true);
            }
            this.signatures.binders(syntax, definition, id, this.table);
            if (is<Aggregate>(data)) {
                if (!this.signatures.declareAggregate(bindings, definition, id, this.table, reports)) return false;
            }
        }
        if (!declareLayouts(bindings, this.table.layouts, reports)) return false;
        if (!this.external.advance(syntax, syntax.fileCount(), reports)) return false;
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const id = order.at(position);
            if (!this.inputs.domains(syntax, bindings, id, reports)) return false;
            if (!this.inputs.waitsForDomain(id) && !this.signatures.declareKinds(syntax, bindings, id, this.table, reports)) return false;
            if (!is<TypeAlias>(syntax.production(bindings.definition(id)))) continue;
            if (!this.inputs.declaration(syntax, bindings, id, reports)) return false;
            if (!this.inputs.pending(id) && !this.form(bindings, id, reports)) return false;
        }
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            if (is<TypeAlias>(syntax.production(bindings.definition(id)))) continue;
            if (!this.inputs.declaration(syntax, bindings, id, reports)) return false;
            if (!this.inputs.pending(id) && !this.form(bindings, id, reports)) return false;
        }
        if (!this.collect(bindings, reports)) return false;
        if (this.inputs.count() === 0 && !this.validate(bindings, reports)) return false;
        return true;
    }

    private form(this: mut<HeaderTasks>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const data = syntax.production(definition);
        if (is<Aggregate>(data)) {
            const type = this.signatures.annotations.get(definition);
            if (type === null) throw new Error("Missing aggregate type");
            if (data.role.same(contractInterface)) {
                const value = this.signatures.annotations.interfaceType(id);
                this.rows.publish(id, new InterfaceHeader(type, value));
            } else {
                const fields = bindings.fieldCount(id);
                this.rows.publish(id, new ClassHeader(type, fields, bindings.hasReferenceDecorator(id)));
            }
            return true;
        }
        const before = reports.findingCount();
        const type = this.signatures.header(syntax, bindings, id, this.table, reports);
        if (type === null || reports.findingCount() !== before) return !reports.stopped();
        if (is<Field>(data)) {
            const access = this.loanAccess(bindings, data.annotation.of(definition));
            this.rows.publish(id, new FieldHeader(type, access));
        } else if (is<ModuleConstant>(data)) this.rows.publish(id, new ConstantHeader(type));
        else if (is<TypeAlias>(data)) this.rows.publish(id, new AliasHeader(type));
        else {
            let receiver: PassingMode | null = null;
            if (is<Routine>(data)) {
                const role = data.modifiers.role;
                if (role.same(routineMethod) && !this.hook(bindings, id, reports)) return false;
                if (role.same(routineMethod) || role.same(routineRequirement)) receiver = this.receiverAccess(syntax, id);
                if (role.same(routineExternalFunction) && !this.external.check(syntax, definition, this.table, type, reports)) {
                    return false;
                }
            }
            if (reports.findingCount() !== before) return true;
            const body = this.bodyResult(syntax, id, type);
            this.rows.publish(id, new CallableHeader(type, receiver, body, this.external.lookup(definition)));
        }
        return !reports.stopped();
    }

    private collectContracts(this: mut<HeaderTasks>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        return this.contracts.collect(bindings, this.table, this.signatures, id.position, reports);
    }

    taskCount(): uint32 { return this.inputs.count(); }
    state(key: HeaderId): HeaderState { return this.inputs.state(key); }
    dependency(id: DeclarationId): HeaderId | null { return this.inputs.forDeclaration(id); }

    private resume(this: mut<HeaderTasks>, bindings: Bindings, key: HeaderId, reports: mut<Reports>): boolean {
        const subject = this.inputs.subject(key);
        const id = ownerOf(subject);
        if (is<BinderDomain>(subject)) return this.signatures.declareKinds(bindings.syntax(), bindings, id, this.table, reports);
        return this.form(bindings, id, reports) && this.collectContracts(bindings, id, reports);
    }

    private failed(this: mut<HeaderTasks>, request: Pending, reports: Reports): Failed {
        const limit = reports.refusedDimension();
        const site = request.site();
        const cause = limit === null ? new Failed(reports.latestCode(), site) : new Failed(new Refused(limit), site);
        return this.inputs.fail(request, cause);
    }

    private acceptConstant(this: mut<HeaderTasks>, bindings: Bindings, need: NeedConstant,
        answer: ConstantAnswer, reports: mut<Reports>): boolean {
        const input = bindings.staticInput(need.site);
        if (input === null) throw new Error("Missing static input");
        const domain = this.inputDomain(input);
        const term = this.table.at(answer.term).shape;
        if (domain === null || !is<StaticValue>(term) || !term.domain.same(domain)) {
            const syntax = bindings.syntax();
            const related = input.binder === null ? null : syntax.span(input.binder);
            reports.report(Finding.plain(issueKIND03, syntax.span(need.site), related));
            return false;
        }
        this.signatures.annotations.assign(need.site, answer.term);
        return true;
    }

    complete(this: mut<HeaderTasks>, bindings: Bindings, key: HeaderId, reply: PrerequisiteAnswer,
        reports: mut<Reports>): HeaderState {
        const request = reply.request;
        if (!key.same(request.task)) throw new Error("Answer belongs to a different task");
        const need = this.inputs.require(request);
        const answer = reply.answer;
        if (is<Failed>(answer)) return this.inputs.fail(request, answer);
        if (is<NeedHeader>(need)) {
            if (!is<Id<HeaderTask>>(answer) || !need.header.same(answer)) throw new Error("Wrong header dependency");
            const dependency = this.inputs.state(answer);
            if (is<Failed>(dependency)) return this.inputs.fail(request, dependency);
            if (!is<Finished>(dependency)) throw new Error("Pending header dependency");
        } else if (is<NeedConstant>(need)) {
            if (!is<ConstantAnswer>(answer) || !answer.declaration.same(need.constant)) throw new Error("Wrong constant");
        }
        const site = bindings.syntax().span(request.site());
        if (!reports.admitWork(chargeDependency, 1, site)) return this.failed(request, reports);
        if (is<NeedConstant>(need) && is<ConstantAnswer>(answer)
            && !this.acceptConstant(bindings, need, answer, reports)) return this.failed(request, reports);
        const next = this.inputs.advance(request);
        if (next !== null) return next;
        const before = reports.findingCount();
        if (!this.resume(bindings, key, reports) || reports.findingCount() !== before) return this.failed(request, reports);
        return this.inputs.finish(request);
    }

    private collect(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        this.claims = declareCapabilities(syntax, bindings, this.table, reports);
        if (this.claims === null) return false;
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            const member = syntax.production(bindings.definition(id));
            if (is<Routine>(member) && member.modifiers.role.same(routineMethod) && bindings.decorator(id) !== null) {
                this.hasHooks = true;
            }
            if (!this.inputs.pending(id) && !this.collectContracts(bindings, id, reports)) return false;
        }
        return true;
    }

    validate(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        this.inputs.assertComplete();
        const syntax = bindings.syntax();
        if (this.claims === null || this.pendingStorage === null) throw new Error("Invalid header completion");
        let witnesses = new Witnesses(bindings, this.contracts, this.conformance);
        const valid = checkOverloads(bindings, this.table, this.signatures, this.domains, reports)
            && witnesses.check(this.table, this.signatures, reports)
            && this.pendingStorage.declare(syntax, bindings, this.table, this.signatures.annotations, reports)
            && checkCapabilities(bindings, this.table, this.signatures.annotations, this.claims, reports)
            && this.signatures.editWork().substitutions.requirements().finishRequirements(this.table, reports);
        this.claims = null;
        return valid;
    }

    finishDomains(this: mut<HeaderTasks>, syntax: Syntax, reports: mut<Reports>): boolean {
        this.inputs.assertComplete();
        if (this.claims !== null) throw new Error("Unchecked header set");
        let applications = new Applications(syntax, this.contracts, this.threadUses);
        if (!applications.check(this.table, this.signatures, reports)) return false;
        let values = this.signatures.editWork().substitutions.requirements();
        if (!values.finishRequirements(this.table, reports)
            || !this.conformance.checkDomains(syntax, this.table, values, this.contracts, reports)) return false;
        this.signatures.close();
        return true;
    }

    finishStorage(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        if (this.pendingStorage === null) throw new Error("Storage already closed");
        if (!reports.hasErrors() && !this.pendingStorage.components(bindings, this.table,
            this.signatures.annotations, this.rows.components, reports)) return false;
        const valid = this.pendingStorage.close(bindings.syntax(), bindings, this.table, this.signatures.annotations, reports);
        this.pendingStorage = null;
        return valid;
    }

    publish(reports: Reports): origins<Headers, this> {
        this.inputs.assertComplete();
        if (this.claims !== null || this.pendingStorage !== null || reports.hasErrors() || reports.stopped()) {
            throw new Error("Cannot publish unfinished headers");
        }
        return new Headers(this.table, this.rows, this.signatures.finished(), this.conformance.finished());
    }

    component(bindings: Bindings, type: TypeId, field: DeclarationId): TypeId | null {
        if (this.table.argumentCount(type) === 0) return this.typeAt(bindings.definition(field));
        const index = this.rows.components.lookup(type.position, field.position);
        return index === null ? null : new Id<TypeRow>(index);
    }

    count(): uint32 { return this.domains.count(); }
    types(): borrow<Types> { return this.table; }
    editTypes(this: mut<HeaderTasks>): mut<Types> { return this.table; }
    resolved(syntax: Syntax, id: DeclarationId): boolean { return this.signatures.annotations.get(syntax.definition(id.position)) !== null; }

    implementation(head: NodeId, requirement: DeclarationId): DeclarationId | null {
        return this.conformance.evidence.implementation(head, requirement);
    }

    requirementType(head: NodeId, member: DeclarationId): TypeId | null {
        return this.conformance.evidence.requirement(head, member);
    }

    declaredType(syntax: Syntax, id: DeclarationId): TypeId {
        const definition = syntax.definition(id.position);
        const data = syntax.production(definition);
        const type = is<Aggregate>(data) && data.role.same(contractInterface)
            ? this.signatures.annotations.interfaceType(id) : this.signatures.annotations.get(definition);
        if (type === null) throw new Error("No declared value type");
        return type;
    }

    inferConstant(this: mut<HeaderTasks>, syntax: Syntax, id: DeclarationId, type: TypeId): void {
        const node = syntax.definition(id.position);
        const data = syntax.production(node);
        if (!is<ModuleConstant>(data) || data.annotation !== null
            || this.resolved(syntax, id)) throw new Error("Not an inferred constant header");
        let formation = this.editFormation();
        formation.annotations.assign(node, type);
        formation.annotations.assign(definitionName(syntax, node), type);
        this.rows.publish(id, new ConstantHeader(type));
    }

    callableType(syntax: Syntax, id: DeclarationId): TypeId {
        const kind = syntax.production(syntax.definition(id.position));
        if (!is<Routine>(kind) && !is<Constructor>(kind)) throw new Error("Not a function");
        return this.declaredType(syntax, id);
    }

    receiverAccess(syntax: Syntax, id: DeclarationId): PassingMode {
        return this.signatures.annotations.receiverAccess(syntax, syntax.definition(id.position));
    }

    resultType(syntax: Syntax, id: DeclarationId): TypeId { return this.table.resultType(this.callableType(syntax, id)); }

    permitsThread(this: mut<HeaderTasks>, syntax: Syntax, type: TypeId, requirement: ThreadCapability, reports: mut<Reports>, site: Span): boolean {
        return new ThreadBounds(syntax, this.table, this.signatures.annotations).supports(type, requirement, this.threadUses, reports, site);
    }

    private signatureResult(syntax: Syntax, id: DeclarationId, signature: TypeId): TypeId | null {
        const result = this.table.resultType(signature);
        const data = syntax.production(syntax.definition(id.position));
        const modifier = is<Routine>(data) ? data.modifiers.suspension : null;
        if (modifier === null) return result;
        return modifier.generator ? null : this.table.argument(result, 0);
    }

    declaredBodyResult(this: mut<HeaderTasks>, syntax: Syntax, id: DeclarationId): TypeId {
        const signature = this.callableType(syntax, id);
        return this.bodyResult(syntax, id, signature);
    }

    bodyResult(this: mut<HeaderTasks>, syntax: Syntax, id: DeclarationId, signature: TypeId): TypeId {
        return this.signatureResult(syntax, id, signature) ?? this.table.primitive(kindVoid);
    }

    matchesBodyResult(syntax: Syntax, id: DeclarationId, signature: TypeId, actual: TypeId): boolean {
        const result = this.signatureResult(syntax, id, signature);
        return result === null ? this.table.kind(actual).same(kindVoid) : result.position === actual.position;
    }

    annotation(syntax: Syntax, id: DeclarationId): NodeId {
        const node = syntax.definition(id.position);
        const routine = syntax.production(node);
        if (!is<Routine>(routine)) throw new Error("Expected routine result");
        return routine.result.of(node);
    }

    sameDomain(left: DeclarationId, right: DeclarationId): boolean {
        return this.domains.at(left.position) === this.domains.at(right.position);
    }

    inputDomain(this: mut<HeaderTasks>, input: StaticInput): TypeId | null {
        return this.signatures.annotations.inputDomain(this.table, input);
    }

    matchesInputDomain(input: StaticInput, domain: TypeId): boolean {
        return this.signatures.annotations.matchesInputDomain(this.table, input, domain);
    }

    arrowOrigins(this: mut<HeaderTasks>, bindings: Bindings, arrow: NodeId, parameters: ParameterList, result: TypeId, reports: mut<Reports>): ResultBindingId | null {
        const origins = new CallableOrigins(arrow, null, null, parameters, result);
        return resultBinding(bindings, this.table, this.signatures.annotations.loans, origins, reports);
    }

    loanAccess(bindings: Bindings, annotation: NodeId): ResultMode {
        return this.signatures.annotations.loans.access(bindings.syntax(), bindings, annotation);
    }

    typeAt(node: NodeId): TypeId | null { return this.signatures.annotations.get(node); }

    parameterAccess(syntax: Syntax, parameter: NodeId): PassingMode { return this.signatures.annotations.access(syntax, parameter); }
}

export function resolveHeaders(bindings: Bindings, reports: mut<Reports>): HeaderTasks | null {
    if (reports.stopped()) return null;
    const syntax = bindings.syntax();
    if (!syntax.admitPass(chargeHeaders, reports)) return null;
    const order = typeOrder(syntax, bindings, reports);
    if (order === null) return null;
    let headers = new HeaderTasks(syntax);
    if (!headers.declare(bindings, order, reports)) return null;
    return move(headers);
}
