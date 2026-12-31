import { checkRest, parameterList } from "../inputs/type-syntax.js";
import { noSource } from "../inputs/origins.js";
import { fit } from "../../types/formation/static.js";
import { routineMethod, contractInterface } from "../../syntax/tokens/declaration-roles.js";
import { is, move, Error, type origins, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Headers, Members } from "../contracts/completed.js";
import {
    AliasHeader,
    CallableHeader,
    ClassHeader,
    ConstantHeader,
    Declarations,
    FieldHeader,
    InterfaceHeader,
    OpenFunction,
    type Header,
    type InspectedHeaders,
} from "../types/publication.js";
import {
    definitionName,
    spelling,
    type Declaration,
    type DeclarationId,
} from "../../names/declarations/declaration.js";
import {
    ComputedFunction,
    Contract as Aggregate,
    Constructor,
    externalOperation,
    TypeAlias,
    ModuleConstant,
    Routine,
    Field,
} from "../../syntax/nodes/declaration.js";
import { checkOverloads } from "../contracts/overloads.js";
import {
    Input,
    sameTypeId,
    StaticCalculation,
    SelectedCall,
    noArguments,
    type TypeId,
    type TypeList,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeDependency, chargeHeaders } from "../../diagnostics/dimensions.js";
import { issueBOUND01 } from "../../diagnostics/codes.js";
import { kindVoid } from "../../types/domains/domains.js";
import { parameters, takesRest } from "../../names/bindings/inputs.js";
import { ThreadBounds, type ThreadClaim } from "../types/threads.js";
import { checkCallbacks } from "../descriptions/callbacks.js";
import { checkClass, ruleOf } from "../inputs/categories.js";
import { checkContents } from "../inputs/class-contents.js";
import { ExternalHead } from "../inputs/bounded.js";
import { contractOf } from "../inputs/external.js";
import { endingTypes } from "../relations/growth.js";
import type { Application, ConstructorUse } from "../inputs/kinds.js";
import { admitsMethod, checkApplications } from "../relations/constructor-bounds.js";
import { coherent } from "../relations/outputs.js";
import { checkCaptures, reduce } from "../relations/reduction.js";
import { binarySlot } from "../relations/operator-bounds.js";
import { Proven, supplier } from "../relations/conditions.js";
import { declareLayouts, declareRecords } from "../inputs/origin-paths.js";
import { typeOrder, type TypeStep } from "../../names/resolution/type-order.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { suspensionOf } from "../../syntax/nodes/production.js";
import { type Node, type NodeId } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { RulesId } from "../../source/external.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Types } from "../../types/formation/formation.js";
import {
    ConstantAnswer,
    conditionPart,
    defaultPart,
    domainPart,
    Failed,
    Finished,
    HeaderInputs,
    NeedConstant,
    NeedExpression,
    refinement,
    NeedHeader,
    Refused,
    type HeaderId,
    type HeaderState,
    type HeaderTask,
    type Pending,
    type PrerequisiteAnswer,
} from "../inputs/inputs.js";
import { checkSuppliers, Witnesses } from "../contracts/interfaces.js";
import { CallableOrigins } from "../inputs/origins.js";
import { inferable, inferred, inferredSignature, outcome, ReturnSource } from "../types/results.js";
import { expectDefaults, formDefaults } from "../contracts/defaults.js";
import { ResourceMethod, checkCapabilities, declareCapabilities, type Claim } from "../types/capabilities.js";
import { Assumption, Scope, type ScopeId } from "../../types/formation/bounds.js";
import { ConditionalType } from "../../syntax/nodes/type-syntax.js";
import { Premises, SignatureFormation } from "../types/annotations.js";

export class HeaderTasks {
    private rows: Declarations;
    private table: Types;
    private signatures: SignatureFormation;
    private settled: uint32;
    private members: Members;
    private inputs: HeaderInputs;
    private claimed: List<ThreadClaim>;
    private claims: List<Claim> | null;
    // The signatures of the texts of `code`, by their declaration.
    private given: PairIndex;
    at(id: DeclarationId): borrow<Header | null, this> {
        return this.rows.at(id);
    }
    constructor(syntax: Syntax) {
        this.members = new Members();
        this.inputs = new HeaderInputs();
        this.claimed = createList<ThreadClaim>();
        this.claims = null;
        this.given = new PairIndex();
        this.rows = new Declarations(syntax.definitionCount());
        this.signatures = new SignatureFormation(syntax.count());
        this.settled = 0;
        this.table = new Types();
    }

    prepareRefinement(this: mut<HeaderTasks>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        return this.signatures.written(bindings, id, this.table, reports);
    }

    editFormation(this: mut<HeaderTasks>): mut<SignatureFormation> {
        this.signatures.requireOpen();
        return this.signatures;
    }

    declare(this: mut<HeaderTasks>, bindings: Bindings, order: List<TypeStep>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            const definition = bindings.definition(id);
            const data = syntax.production(definition);
            if (is<Field>(data)) {
                const annotation = data.annotation.of(definition);
                this.signatures.annotations.loans.authorize(bindings, annotation, true);
                if (!this.signatures.annotations.loans.validSources(syntax, annotation, reports)) {
                    return false;
                }
            }
            if (!this.signatures.binders(bindings, id, this.table, reports)) {
                return false;
            }
            if (
                is<Aggregate>(data) &&
                !this.signatures.declareAggregate(bindings, definition, id, this.table, reports)
            ) {
                return false;
            }
        }
        if (!declareRecords(bindings, this.table, 0, reports)) {
            return false;
        }
        expectDefaults(bindings, order, this.table);
        // The contract of an external operation asks which classes are copied.
        this.claims = declareCapabilities(bindings, this.table, reports);
        if (this.claims === null) {
            return false;
        }
        for (let position: uint32 = 0; position < rowCount(order); position += 1) {
            const step = rowAt(order, position);
            const id = step.declaration;
            if (step.completion) {
                if (
                    !this.inputs.conditions(bindings, id, reports) ||
                    (!this.inputs.waitsForConditions(id) &&
                        !this.signatures.declareConditions(bindings, id, this.table, reports)) ||
                    !this.inputs.defaults(bindings, id, reports)
                ) {
                    return false;
                }
                if (
                    !this.inputs.waitsForDefaults(id) &&
                    !formDefaults(bindings, id, this.table, this.signatures, reports)
                ) {
                    return false;
                }
                continue;
            }
            if (!this.inputs.domains(bindings, id, reports)) {
                return false;
            }
            if (!this.inputs.waitsForDomain(id) && !this.signatures.declareKinds(bindings, id, this.table, reports)) {
                return false;
            }
            if (is<TypeAlias>(syntax.production(bindings.definition(id))) && !this.start(bindings, id, reports)) {
                return false;
            }
        }
        // Loanless domains are a consequence of the written conditions.
        if (
            !this.signatures.sealConditions(bindings, this.table, reports) ||
            !declareLayouts(bindings, this.table, reports)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const key = this.inputs.afterLayouts(i);
            if (key !== null) {
                if (!this.resume(bindings, key, reports)) {
                    return false;
                }
                this.inputs.formed(key);
            }
        }
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            const definition = bindings.definition(id);
            const alias = syntax.production(definition);
            if (is<TypeAlias>(alias)) {
                if (!this.arms(bindings, id, alias.target.of(definition), reports)) {
                    return false;
                }
                continue;
            }
            if (bindings.whole(id).same(id) && !this.start(bindings, id, reports)) {
                return false;
            }
        }
        return this.collect(bindings, reports) && (this.needsEvaluation() || this.validate(bindings, reports));
    }

    // The header of a text of `code`, whose names stand for these types and whose signature is the closed function type. It can
    // wait for a constant.
    append(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        id: DeclarationId,
        closed: TypeList,
        signature: TypeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        this.extend(bindings);
        this.given.insert(id.position, 0, signature.position);
        if (!this.signatures.append(syntax, definition, closed, this.table, reports)) {
            return false;
        }
        const first = syntax.fileOf(definition).start;
        if (!declareRecords(bindings, this.table, first, reports) || !this.inputs.declaration(bindings, id, reports)) {
            return false;
        }
        return this.inputs.pending(id) || this.form(bindings, id, reports);
    }

    // Each declaration has a place for its header, also one of a text with a finding in its names.
    extend(this: mut<HeaderTasks>, bindings: Bindings): void {
        this.rows.extend(bindings.count());
    }

    // The applications of the available headers, including the next group of texts.
    settle(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        const end = rowCount(this.signatures.work().kinds.applications);
        const first = this.settled;
        if (first < end) {
            if (!this.applications(bindings, first, reports)) {
                return false;
            }
            this.settled = end;
        }
        return this.signatures.substitutions.requirements().finishRequirements(this.table, reports);
    }

    // The true arm starts after its pattern. Restore the parent before
    // entering the false result, which may itself begin another equation.
    private arms(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        owner: DeclarationId,
        target: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        let boundaries: PairIndex | null = null;
        let current: ScopeId | null = null;
        for (let i = target.position; i < syntax.subtreeEnd(target); i += 1) {
            const node = new Id<Node>(i);
            if (boundaries !== null) {
                const entry = boundaries.lookup(i, 0);
                if (entry !== null) {
                    current = entry === 0 ? null : new Id<Scope>(entry - 1);
                }
                if (current !== null) {
                    this.signatures.arm(node, current);
                }
            }
            const data = syntax.production(node);
            if (!is<ConditionalType>(data)) {
                continue;
            }
            const application = this.signatures.annotations.get(node);
            if (application === null) {
                continue;
            }
            if (boundaries === null) {
                boundaries = new PairIndex();
            }
            const head = this.table.applicationHead(application);
            const index = boundaries.lookup(i, 1) ?? 0;
            const row = this.table.equations.at(head, index);
            if (row === null) {
                continue;
            }
            const parent = current ?? this.signatures.scope(bindings, owner);
            let branch = new Premises(new Scope(owner, parent), true);
            const fact = new Assumption(row.predicate, data.condition.of(node));
            if (!branch.add(this.table, row.subject, fact, syntax, reports)) {
                return false;
            }
            const local = branch.finish(this.table);
            if (local !== null) {
                const no = data.no.of(node);
                boundaries.insert(data.yes.of(node).position, 0, local.position + 1);
                boundaries.insert(no.position, 0, current === null ? 0 : current.position + 1);
                boundaries.insert(no.position, 1, index + 1);
            }
        }
        return true;
    }

    private computed(this: mut<HeaderTasks>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const position = this.given.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Missing signature of a text");
        }
        const signature = new Id<TypeRow>(position);
        const before = reports.findingCount();
        if (
            !this.signatures.computed(bindings, id, signature, this.table, reports) ||
            reports.findingCount() !== before
        ) {
            return !reports.stopped();
        }
        this.rows.publish(id, new CallableHeader(signature, null, this.table.resultType(signature), null, null));
        return true;
    }

    // The class of a member. Null for a function.
    private ownerType(bindings: Bindings, id: DeclarationId): TypeId | null {
        const parent = bindings.parent(id);
        return parent === null ? null : this.signatures.annotations.get(bindings.definition(parent));
    }

    private start(this: mut<HeaderTasks>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        return (
            this.inputs.declaration(bindings, id, reports) &&
            (this.inputs.pending(id) || this.form(bindings, id, reports))
        );
    }

    private normalize(this: mut<HeaderTasks>, bindings: Bindings, node: NodeId, reports: mut<Reports>): boolean {
        const prior = this.signatures.annotations.get(node);
        if (prior === null || !this.table.open(prior)) {
            return true;
        }
        let headers = this.view();
        const subject = headers.subjectAt(bindings, node, prior);
        const type = reduce(bindings, headers, subject, bindings.syntax().span(node), reports);
        if (type !== null && type.position !== prior.position) {
            this.signatures.annotations.refine(node, prior, type);
        }
        return type !== null;
    }

    private form(this: mut<HeaderTasks>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const data = syntax.production(definition);
        if (is<Aggregate>(data)) {
            const type = this.signatures.annotations.get(definition);
            if (type === null) {
                throw new Error("Missing aggregate type");
            }
            if (data.role.same(contractInterface)) {
                this.rows.publish(id, new InterfaceHeader(type));
            } else {
                const fields = bindings.fieldCount(id);
                const rule = ruleOf(bindings, id);
                if (rule !== null && rule.finish) {
                    this.rows.hooks.insert(id.position, 1, id.position);
                }
                this.rows.publish(id, new ClassHeader(type, fields, bindings.hasReferenceDecorator(id), rule));
                return checkClass(bindings, id, this.table, type, reports);
            }
            return true;
        }
        if (is<ComputedFunction>(data)) {
            return this.computed(bindings, id, reports);
        }
        const before = reports.findingCount();
        if (is<Routine>(data) || is<Constructor>(data)) {
            if (!this.signatures.written(bindings, id, this.table, reports)) {
                return !reports.stopped();
            }
            const list = parameters(syntax, definition);
            if (list !== null && this.table.equations.count() !== 0) {
                for (let i: uint32 = 0; i < list.count; i += 1) {
                    if (!this.normalize(bindings, syntax.child(definition, list.first + i), reports)) {
                        return !reports.stopped();
                    }
                }
                const output = is<Routine>(data) ? data.result : null;
                if (output !== null && !this.normalize(bindings, output.of(definition), reports)) {
                    return !reports.stopped();
                }
            }
        }
        if (is<Routine>(data) && data.result === null) {
            return this.unwritten(bindings, id, data, reports);
        }
        const type = this.signatures.header(bindings, id, this.table, reports);
        if (type === null || reports.findingCount() !== before) {
            return !reports.stopped();
        }
        if (is<Field>(data)) {
            const parent = bindings.parent(id);
            if (parent === null) {
                throw new Error("Field without class");
            }
            const annotation = data.annotation.of(definition);
            const access = this.signatures.annotations.loans.access(annotation);
            this.rows.publish(id, new FieldHeader(parent, type, access, data, noSource(bindings, annotation)));
        } else if (is<ModuleConstant>(data)) {
            this.rows.publish(id, new ConstantHeader(type));
        } else if (is<TypeAlias>(data)) {
            this.rows.publish(id, new AliasHeader(type));
        } else {
            return this.callable(bindings, id, type, reports);
        }
        return !reports.stopped();
    }

    private callable(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        id: DeclarationId,
        type: TypeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const data = syntax.production(definition);
        const before = reports.findingCount();
        if ((!is<Routine>(data) || data.result !== null) && takesRest(syntax, definition)) {
            const input = this.table.input(type, this.table.parameterCount(type) - 1);
            checkRest(syntax, definition, this.table, input, reports);
        }
        const receiver = this.signatures.annotations.receiver(bindings, definition);
        let external: RulesId | null = null;
        if (
            is<Routine>(data) &&
            receiver !== null &&
            data.modifiers.role.same(routineMethod) &&
            bindings.decorator(id) !== null
        ) {
            const hook = new ResourceMethod(id, receiver, this.table.kind(this.table.resultType(type)));
            if (!hook.check(bindings, this.rows.hooks, reports)) {
                return false;
            }
        }
        if ((is<Routine>(data) || is<Constructor>(data)) && externalOperation(data) && !syntax.outlined(definition)) {
            const rules = contractOf(
                bindings,
                new ExternalHead(id, type, this.ownerType(bindings, id), receiver),
                this.table,
                reports,
            );
            if (rules === null) {
                return !reports.stopped();
            }
            external = this.rows.contract(move(rules));
        }
        if (reports.findingCount() !== before) {
            return true;
        }
        const body = this.bodyResult(syntax, id, type);
        this.rows.publish(id, new CallableHeader(type, receiver, body, external, suspensionOf(data)));
        return !reports.stopped();
    }

    // A function that does not write its result. Without a value in a `return` the result is known at once.
    private unwritten(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        id: DeclarationId,
        data: Routine,
        reports: mut<Reports>,
    ): boolean {
        const before = reports.findingCount();
        const inputs = parameterList(bindings, bindings.definition(id), this.signatures.annotations);
        if (inputs === null || reports.findingCount() !== before || !inferable(bindings, id, data, reports)) {
            return !reports.stopped();
        }
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        if (takesRest(syntax, definition)) {
            const last = inputs.types().count() - 1;
            checkRest(syntax, definition, this.table, new Input(inputs.types().at(last), inputs.access(last)), reports);
            if (reports.findingCount() !== before || reports.stopped()) {
                return !reports.stopped();
            }
        }
        const receiver = this.signatures.annotations.receiver(bindings, definition);
        this.rows.open(new OpenFunction(id, receiver, move(inputs)));
        if (inferred(syntax, bindings.definition(id))) {
            return true;
        }
        const nothing = this.table.primitive(kindVoid);
        return this.completeResult(bindings, id, nothing, createList<ReturnSource>(), reports);
    }

    // The body of the function gives this type with these `return` expressions. A finding leaves the function without a header.
    completeResult(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        id: DeclarationId,
        result: TypeId,
        returns: owned<List<ReturnSource>>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const open = this.rows.opening(id);
        const origins = new CallableOrigins(
            definition,
            bindings.parent(id),
            open.receiver,
            open.inputs,
            outcome(syntax, definition, result, this.table),
        );
        const type = inferredSignature(bindings, origins, this.table, reports);
        if (type === null) {
            this.rows.refuseBody(id);
            return !reports.stopped();
        }
        this.rows.give(id, move(returns));
        this.signatures.annotations.assign(definition, type);
        return this.callable(bindings, id, type, reports);
    }

    refuseBody(this: mut<HeaderTasks>, id: DeclarationId): void {
        this.rows.refuseBody(id);
    }
    refusedBody(id: DeclarationId): boolean {
        return this.rows.refusedBody(id);
    }
    // Whether the body of the function still has to say the result.
    waitsForResult(id: DeclarationId): boolean {
        return this.rows.waits(id);
    }

    private collectContracts(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        id: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        return this.members.contracts.collect(bindings, this.table, this.signatures, id.position, reports);
    }

    // For a source that mentions only completed records: a prerequisite, a round of `code`, or a body after a stage was refused.
    view(this: mut<HeaderTasks>): origins<Headers, this> {
        return new Headers(this.table, this.rows, this.signatures, this.members, this.claimed);
    }

    number(this: mut<HeaderTasks>, id: DeclarationId, position: uint32): void {
        this.rows.number(id, position);
    }

    term(id: DeclarationId): TypeId | null {
        return this.rows.term(id);
    }

    learn(this: mut<HeaderTasks>, node: NodeId, term: TypeId): void {
        this.rows.learn(node, term);
    }
    refuseAnswer(this: mut<HeaderTasks>, node: NodeId): void {
        this.rows.refuseAnswer(node);
    }

    needsEvaluation(): boolean {
        return this.inputs.count() !== 0 || this.table.calculations.checks.count() !== 0;
    }

    taskCount(): uint32 {
        return this.inputs.count();
    }
    consumer(site: NodeId): uint32 | null {
        return this.inputs.consumer(site);
    }
    input(site: NodeId): NeedConstant | null {
        return this.inputs.input(site);
    }
    argumentCount(): uint32 {
        return this.inputs.argumentCount();
    }
    argument(position: uint32): NeedConstant {
        return this.inputs.argument(position);
    }
    state(key: HeaderId): HeaderState {
        return this.inputs.state(key);
    }
    dependency(id: DeclarationId): HeaderId | null {
        return this.inputs.forDeclaration(id);
    }
    defaultsOf(id: DeclarationId): HeaderId | null {
        return this.inputs.defaultsOf(id);
    }

    private resume(this: mut<HeaderTasks>, bindings: Bindings, key: HeaderId, reports: mut<Reports>): boolean {
        const subject = this.inputs.subject(key);
        const id = subject.declaration;
        if (subject.part.same(domainPart)) {
            return this.signatures.declareKinds(bindings, id, this.table, reports);
        }
        if (subject.part.same(conditionPart)) {
            return (
                this.signatures.declareConditions(bindings, id, this.table, reports) &&
                this.signatures.sealDeclaration(bindings, id, this.table, reports)
            );
        }
        if (subject.part.same(defaultPart)) {
            return formDefaults(bindings, id, this.table, this.signatures, reports);
        }
        return this.form(bindings, id, reports) && this.collectContracts(bindings, id, reports);
    }

    private failed(this: mut<HeaderTasks>, request: Pending, reports: Reports): Failed {
        const limit = reports.refusedDimension();
        const site = request.site();
        const cause = limit === null ? new Failed(reports.latestCode(), site) : new Failed(new Refused(limit), site);
        return this.inputs.fail(request, cause);
    }

    // The input has an identity before its initializer has been checked.
    constantInput(this: mut<HeaderTasks>, bindings: Bindings, need: NeedConstant): TypeId | null {
        const owner = bindings.associated(need.constant);
        if (owner === null) {
            return bindings.computedExtent(need.site) ? this.rows.learned(need.site) : this.term(need.constant);
        }
        const input = bindings.staticInput(need.site);
        if (input === null) {
            throw new Error("Missing static input");
        }
        // The checked initializer fixes the domain. Only the surrounding
        // input may request an exact value conversion.
        const path = bindings.memberPath(need.site);
        if (path === "") {
            return this.term(need.constant);
        }
        const domain = this.signatures.annotations.inputDomain(this.table, input);
        const receiver = this.signatures.annotations.get(bindings.definition(owner));
        const operation = new SelectedCall(need.constant, receiver, noArguments, path);
        if (domain === null) {
            return null;
        }
        const term = this.table.computation(new StaticCalculation(operation, noArguments, domain));
        this.table.calculations.locate(term, bindings.memberSite(need.site) ?? need.site);
        return term;
    }

    private acceptConstant(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        node: NodeId,
        answer: ConstantAnswer,
        reports: mut<Reports>,
    ): boolean {
        const input = bindings.staticInput(node);
        if (input === null) {
            throw new Error("Missing static input");
        }
        const domain = this.signatures.annotations.inputDomain(this.table, input);
        const term = fit(this.table, answer.term, domain, bindings.syntax().span(node), reports);
        if (term === null) {
            return false;
        }
        this.signatures.annotations.assign(node, term);
        return true;
    }

    complete(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        key: HeaderId,
        reply: PrerequisiteAnswer,
        reports: mut<Reports>,
    ): HeaderState {
        const request = reply.request;
        if (!key.same(request.task)) {
            throw new Error("Answer belongs to a different task");
        }
        const need = this.inputs.require(request);
        const answer = reply.answer;
        if (is<Failed>(answer)) {
            return this.inputs.fail(request, answer);
        }
        if (is<NeedHeader>(need)) {
            if (!is<Id<HeaderTask>>(answer) || !need.header.same(answer)) {
                throw new Error("Wrong header dependency");
            }
            const dependency = this.inputs.state(answer);
            if (is<Failed>(dependency)) {
                return this.inputs.fail(request, dependency);
            }
            if (!is<Finished>(dependency)) {
                throw new Error("Pending header dependency");
            }
        } else if (is<NeedExpression>(need)) {
            if (
                !is<ConstantAnswer>(answer) ||
                !answer.declaration.same(need.owner) ||
                !sameTypeId(this.rows.learned(need.site), answer.term)
            ) {
                throw new Error("Wrong expression");
            }
        } else if (is<NeedConstant>(need)) {
            if (!is<ConstantAnswer>(answer) || !answer.declaration.same(need.constant)) {
                throw new Error("Wrong constant");
            }
        } else {
            if (
                !is<ConstantAnswer>(answer) ||
                !answer.declaration.same(need.request.environment.owner) ||
                !sameTypeId(this.table.calculations.answer(need.request.term), answer.term)
            ) {
                throw new Error("Wrong calculation");
            }
        }
        const site = bindings.syntax().span(request.site());
        if (!reports.admitWork(chargeDependency, 1, site)) {
            return this.failed(request, reports);
        }
        if (is<NeedConstant | NeedExpression>(need) && is<ConstantAnswer>(answer)) {
            const check = is<NeedExpression>(need) ? refinement(bindings, need.owner) : null;
            if (check !== null && check.same(request.site())) {
                const definition = bindings.definition(answer.declaration);
                const form = bindings.syntax().production(definition);
                if (!is<TypeAlias>(form)) {
                    throw new Error("Expected a scalar alias");
                }
                this.signatures.annotations.assign(form.target.of(definition), answer.term);
            } else if (!this.acceptConstant(bindings, request.site(), answer, reports)) {
                return this.failed(request, reports);
            }
        }
        const next = this.inputs.advance(request);
        if (next !== null) {
            return next;
        }
        const before = reports.findingCount();
        const done = this.resume(bindings, key, reports);
        const pending = this.table.calculations.blocked;
        if (pending !== null) {
            return this.inputs.wait(request, pending);
        }
        return done && reports.findingCount() === before ? this.inputs.finish(request) : this.failed(request, reports);
    }

    private collect(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            if (!this.inputs.pending(id) && !this.collectContracts(bindings, id, reports)) {
                return false;
            }
        }
        return true;
    }

    // Resume just the comparison needed by an early use of a concrete claim.
    member(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        head: NodeId,
        required: DeclarationId,
        reports: mut<Reports>,
    ): boolean | DeclarationId {
        const contract = this.members.contracts.atHead(head);
        let witnesses = new Witnesses(bindings, this.members.conformance);
        const answer = witnesses.member(this.table, this.signatures, contract, required, reports);
        if (!is<Id<TypeRow>>(answer)) {
            return answer;
        }
        let headers = this.view();
        const slot = binarySlot(bindings, headers, required, answer, contract.site);
        const proof = slot === null ? null : supplier(bindings, headers, slot, bindings.definition(required), reports);
        const method = is<Proven>(proof) && proof.supplier !== null ? bindings.ownerOf(proof.supplier) : null;
        if (method === null || method.same(required)) {
            const finding = Finding.plain(issueBOUND01, bindings.syntax().span(contract.site), null);
            return this.members.conformance.refuse(head, required, move(finding), reports);
        }
        this.members.conformance.implement(head, required, method, false);
        return true;
    }

    membersReady(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        const limit = bindings.count();
        const groups = this.members.contracts.groupCount();
        for (let index: uint32 = 0; index < groups; index += 1) {
            const count = this.members.contracts.group(index).count();
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const contract = this.members.contracts.inGroup(this.members.contracts.group(index), slot);
                const parent = contract.environment.owner.position;
                for (let member = parent + 1; member < limit; member += 1) {
                    if (!bindings.syntax().belongsTo(member, parent)) {
                        break;
                    }
                    const required = bindings.declarationAt(member);
                    const answer = this.member(bindings, contract.head, required, reports);
                    if (!is<Id<Declaration>>(answer) && !answer) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    validate(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        this.inputs.assertComplete();
        const verified =
            checkOverloads(bindings, this.table, this.signatures, reports) &&
            this.membersReady(bindings, reports) &&
            this.promises(bindings, reports) &&
            checkContents(bindings, this.table, this.signatures.annotations, reports) &&
            checkSuppliers(bindings, this.members.conformance.evidence, this.rows, reports) &&
            this.callbacks(bindings, reports);
        if (this.claims === null || this.members.storage.complete) {
            throw new Error("Invalid header completion");
        }
        const valid =
            verified &&
            this.members.storage.declare(bindings, this.table, this.signatures.annotations, reports) &&
            checkCapabilities(
                bindings,
                new ThreadBounds(bindings.syntax(), this.table, this.signatures.annotations),
                this.claims,
                this.claimed,
                reports,
            ) &&
            this.signatures.substitutions.requirements().finishRequirements(this.table, reports);
        this.claims = null;
        return valid;
    }

    private promises(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            let headers = this.view();
            if (!coherent(bindings, headers, bindings.declarationAt(i), reports)) {
                return false;
            }
        }
        let checked = this.view();
        if (!checkCaptures(bindings, checked, reports)) {
            return false;
        }
        const count = this.members.conformance.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const pair = this.members.conformance.pair(i);
            let headers = this.view();
            if (!admitsMethod(bindings, headers, pair, reports)) {
                return false;
            }
        }
        return true;
    }

    private callbacks(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        let headers = this.view();
        return checkCallbacks(bindings, headers, reports);
    }

    private applications(this: mut<HeaderTasks>, bindings: Bindings, first: uint32, reports: mut<Reports>): boolean {
        let written = createList<Application | ConstructorUse>();
        const applications: borrow<List<Application | ConstructorUse>> = this.signatures.work().kinds.applications;
        for (let index = first; index < rowCount(applications); index += 1) {
            appendRow(written, rowAt(applications, index));
        }
        let headers = this.view();
        return checkApplications(bindings, headers, written, reports);
    }

    finishDomains(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        this.inputs.assertComplete();
        if (this.claims !== null) {
            throw new Error("Unchecked header set");
        }
        if (!this.settle(bindings, reports)) {
            return false;
        }
        let values = this.signatures.substitutions.requirements();
        if (!this.members.conformance.checkDomains(syntax, this.table, values, reports)) {
            return false;
        }
        this.signatures.close();
        return true;
    }

    finishStorage(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        if (this.members.storage.complete) {
            throw new Error("Storage already closed");
        }
        const ends = endingTypes(bindings, this.view(), reports);
        if (ends === null) {
            return false;
        }
        // Nothing can be closed. The finding ends the check before anybody asks for storage.
        if (!ends) {
            this.members.storage.complete = true;
            return true;
        }
        if (!reports.hasErrors() && !this.members.storage.components(bindings, this.table, this.signatures, reports)) {
            return false;
        }
        const valid = this.members.storage.close(bindings, this.table, this.signatures.annotations, reports);
        this.members.storage.complete = true;
        return valid;
    }

    // For the program. Every declaration is there and checked.
    publish(this: mut<HeaderTasks>, reports: Reports): origins<Headers, this> {
        this.inputs.assertComplete();
        if (this.claims !== null || !this.members.storage.complete || reports.hasErrors() || reports.stopped()) {
            throw new Error("Cannot publish unfinished headers");
        }
        this.members.conformance.finished();
        this.signatures.publish();
        return new Headers(this.table, this.rows, this.signatures, this.members, this.claimed);
    }

    count(): uint32 {
        return this.rows.count();
    }
    types(): borrow<Types> {
        return this.table;
    }
    editTypes(this: mut<HeaderTasks>): mut<Types> {
        return this.table;
    }
    intoTypes(this: owned<HeaderTasks>, reports: Reports, inspected: mut<InspectedHeaders>): Types {
        if (reports.inspecting) {
            const replacement = new Declarations(0);
            const declarations = move(this.rows);
            this.rows = move(replacement);
            inspected.rows = move(declarations);
            const emptyFormation = new SignatureFormation(0);
            const formation = move(this.signatures);
            this.signatures = move(emptyFormation);
            inspected.substitutions = move(formation).takeSubstitutions();
        }
        const empty = new Types();
        const table = move(this.table);
        this.table = move(empty);
        return move(table);
    }
    resolved(syntax: Syntax, id: DeclarationId): boolean {
        return this.signatures.annotations.get(syntax.definition(id.position)) !== null;
    }

    implementation(head: NodeId, requirement: DeclarationId): DeclarationId | null {
        return this.members.conformance.evidence.implementation(head, requirement);
    }

    declaredType(syntax: Syntax, id: DeclarationId): TypeId {
        const definition = syntax.definition(id.position);
        const data = syntax.production(definition);
        const type =
            is<Aggregate>(data) && data.role.same(contractInterface)
                ? this.signatures.annotations.interfaceType(id)
                : this.signatures.annotations.get(definition);
        if (type === null) {
            throw new Error("No declared value type");
        }
        return type;
    }

    inferConstant(this: mut<HeaderTasks>, syntax: Syntax, id: DeclarationId, type: TypeId): void {
        const node = syntax.definition(id.position);
        const data = syntax.production(node);
        if (!is<ModuleConstant>(data) || data.annotation !== null || this.resolved(syntax, id)) {
            throw new Error("Not an inferred constant header");
        }
        let formation = this.editFormation();
        formation.annotations.assign(node, type);
        formation.annotations.assign(definitionName(syntax, node), type);
        this.rows.publish(id, new ConstantHeader(type));
    }

    // The value of a pattern of a module was taken apart. Each new name gets the type of its field.
    inferParts(this: mut<HeaderTasks>, bindings: Bindings, whole: DeclarationId, record: TypeId): void {
        for (let next = whole.position + 1; next < bindings.count(); next += 1) {
            const id = bindings.declarationAt(next);
            if (bindings.whole(id).same(id)) {
                return;
            }
            const name = bindings.nameNode(id);
            const position = this.table.fieldPosition(record, spelling(bindings.syntax(), name));
            if (position === null) {
                throw new Error("Missing part of a pattern");
            }
            const type = this.table.part(record, position);
            let formation = this.editFormation();
            formation.annotations.assign(bindings.definition(id), type);
            formation.annotations.assign(name, type);
            this.rows.publish(id, new ConstantHeader(type));
        }
    }

    callableType(syntax: Syntax, id: DeclarationId): TypeId {
        const kind = syntax.production(syntax.definition(id.position));
        if (!is<Routine>(kind) && !is<Constructor>(kind)) {
            throw new Error("Not a function");
        }
        return this.declaredType(syntax, id);
    }

    resultType(syntax: Syntax, id: DeclarationId): TypeId {
        return this.table.resultType(this.callableType(syntax, id));
    }

    private signatureResult(syntax: Syntax, id: DeclarationId, signature: TypeId): TypeId | null {
        const result = this.table.resultType(signature);
        const modifier = suspensionOf(syntax.production(syntax.definition(id.position)));
        if (modifier === null) {
            return result;
        }
        return modifier.yields() ? null : this.table.argument(result, 0);
    }

    private bodyResult(this: mut<HeaderTasks>, syntax: Syntax, id: DeclarationId, signature: TypeId): TypeId {
        return this.signatureResult(syntax, id, signature) ?? this.table.primitive(kindVoid);
    }
}

export function resolveHeaders(bindings: Bindings, reports: mut<Reports>): HeaderTasks | null {
    if (reports.stopped()) {
        return null;
    }
    const syntax = bindings.syntax();
    if (!syntax.admitPass(chargeHeaders, reports)) {
        return null;
    }
    const order = typeOrder(bindings, reports);
    if (order === null) {
        return null;
    }
    let headers = new HeaderTasks(syntax);
    // What a finding did not reach stays usable.
    if (!headers.declare(bindings, order, reports) && reports.stopped()) {
        return null;
    }
    return move(headers);
}
