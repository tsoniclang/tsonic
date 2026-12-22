import { chargeHeaders, chargeSubstitution } from "../model/charges.js";
import { issueCAP01, issueORIGIN01, issueRESOURCE01, issueSIG07, issueSIG08, issueSIG09, issueSUSPEND01 } from "../model/codes.js";
import { kindAbsence, kindBoolean, kindInterface, kindNever, kindNominal, kindSequence, kindString, kindTask,
    kindUInt32, kindVariable, kindVoid, kindWildcard } from "../model/type-kinds.js";
import { formArrow, formArrowParameter, formBindingName, formBooleanType, formCall, formConst, formConstructor,
    formConstructorTarget, formExternalFunction, formField, formFunctionType, formGroupedType, formInterface,
    formLet, formMagnitude, formMethod, formModuleConstant, formNeverType, formNullType, formParameter,
    formReceiverName, formReceiverParameter, formRequirement, formSelfType, formSignatureInput, formStaticMethod,
    formStringType, formTypeAlias, formTypeApplication, formTypeArguments, formTypeHead, formTypeName,
    formUndefinedType, formUninitializedLet, formUnionType, formValueName, formVoidType } from "../syntax/forms.js";
import type { CoreDeclaration } from "../model/core.js";
import { NodeList } from "../model/id-lists.js";
import { conventionRoot, LoanPositions, resultBinding } from "./origins.js";
import { staticLiteral } from "./static.js";
import { type Bindings, extentInput, type StaticInput } from "../binding/scopes.js";
import { type DeclarationId, NodeId, sameTypeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { move, Error, invalidRange, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { mutablePassing, ownedPassing, readPassing, type PassingMode, atomicDomain, ParameterList, TypeList, type Types } from "../types/formation.js";
import { Kinds } from "./kinds.js";
import { armPosition, inputPosition, storagePosition, Substitutions, ValueRequirements } from "../types/substitution.js";

export class Annotations {
    private rows: Uint32Vector;
    loans: LoanPositions;
    private conventions: PairIndex;
    private interfaces: PairIndex;

    declareInterface(this: mut<Annotations>, id: DeclarationId, template: TypeId): void {
        this.interfaces.insert(id.index(), 0, template.index());
    }

    interfaceType(id: DeclarationId): TypeId | null {
        const index = this.interfaces.lookup(id.index(), 0);
        return index === null ? null : new TypeId(index);
    }

    constructor(nodes: uint32) {
        this.loans = new LoanPositions();
        this.conventions = new PairIndex();
        this.interfaces = new PairIndex();
        this.rows = new Uint32Vector(nodes);
        this.rows.reserve(nodes);
        for (let index: uint32 = 0; index < nodes; index += 1) this.rows.append(0);
    }

    assign(this: mut<Annotations>, node: NodeId, type: TypeId): void {
        if (this.rows.at(node.index()) !== 0) throw new Error("Duplicate annotation decision");
        this.rows.replace(node.index(), type.index() + 1);
    }

    private binderDomain(types: Types, binder: NodeId): TypeId | null {
        const formal = this.get(binder);
        return formal === null ? null : types.staticDomain(formal);
    }

    inputDomain(types: mut<Types>, input: StaticInput): TypeId | null {
        return input.binder === null ? types.primitive(kindUInt32) : this.binderDomain(types, input.binder);
    }

    matchesInputDomain(types: Types, input: StaticInput, domain: TypeId): boolean {
        return input.binder === null ? types.kind(domain).same(kindUInt32) : sameTypeId(this.binderDomain(types, input.binder), domain);
    }

    forget(this: mut<Annotations>, start: uint32, end: uint32): void {
        for (let position = start; position < end; position += 1) this.rows.replace(position, 0);
    }

    authorize(this: mut<Annotations>, syntax: Syntax, bindings: Bindings, parameter: NodeId): void {
        const application = inputRoot(syntax, parameter);
        if (!syntax.kind(application).same(formTypeApplication)) return;
        const head = syntax.child(application, 0);
        const binding = bindings.coreType(head);
        if (binding === null) return;
        if (binding.isMutableAccess() || binding.isOwnedAccess()) {
            this.conventions.insert(application.index(), binding.isMutableAccess() ? 0 : 1, parameter.index());
        }
    }

    permits(application: NodeId, exclusive: boolean): boolean {
        return this.conventions.lookup(application.index(), exclusive ? 0 : 1) !== null;
    }

    access(syntax: Syntax, parameter: NodeId): PassingMode {
        const application = inputRoot(syntax, parameter);
        const mutable = this.conventions.lookup(application.index(), 0);
        if (mutable !== null && mutable === parameter.index()) return mutablePassing;
        const consumed = this.conventions.lookup(application.index(), 1);
        if (consumed !== null && consumed === parameter.index()) return ownedPassing;
        return readPassing;
    }

    receiverAccess(syntax: Syntax, definition: NodeId): PassingMode {
        if (!syntax.kind(definition).same(formMethod) && !syntax.kind(definition).same(formRequirement)) {
            throw new Error("Not an instance method");
        }
        const receiver = syntax.receiver(definition);
        return receiver === null ? readPassing : this.access(syntax, receiver);
    }

    get(node: NodeId): TypeId | null {
        const row = this.rows.at(node.index());
        return row === 0 ? null : new TypeId(row - 1);
    }
}

function inputRoot(syntax: Syntax, parameter: NodeId): NodeId {
    return conventionRoot(syntax, syntax.child(parameter, 1));
}

function callable(syntax: Syntax, bindings: Bindings, node: NodeId, types: mut<Types>, annotations: Annotations,
    reports: mut<Reports>, owner: DeclarationId | null): TypeId | null {
    const result = syntax.kind(node).same(formConstructor) ? types.primitive(kindVoid) : annotations.get(syntax.result(node));
    if (result === null) return null;
    let items = new ParameterList();
    for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
        const parameter = syntax.parameter(node, slot);
        const type = annotations.get(parameter);
        if (type === null) return null;
        items.append(type, annotations.access(syntax, parameter));
    }
    const receiver = syntax.kind(node).same(formMethod) || syntax.kind(node).same(formRequirement)
        ? annotations.receiverAccess(syntax, node) : null;
    const binding = resultBinding(syntax, bindings, types, annotations.loans, node, receiver, items, result, owner, reports);
    if (binding === null) return null;
    const modifier = syntax.functionModifier(node);
    if (modifier !== null) {
        const expected = !modifier.generator ? kindTask : kindSequence;
        if (!types.kind(result).same(expected) || binding.index() !== types.ownedBinding().index()) {
            reports.report(Finding.suspension(issueSUSPEND01, syntax.span(syntax.result(node)), modifier.span));
            return null;
        }
        if (modifier.generator) {
            for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
                const input = syntax.parameter(node, slot);
                if (!annotations.access(syntax, input).owned()) {
                    reports.report(Finding.suspension(issueSUSPEND01, syntax.span(input), modifier.span));
                    return null;
                }
            }
        }
    }
    return types.callable(items, result, binding);
}

function union(syntax: Syntax, node: NodeId, types: mut<Types>, annotations: Annotations,
    items: mut<TypeList>, requirements: mut<ValueRequirements>, reports: mut<Reports>): TypeId | null {
    items.clear();
    for (let arm: uint32 = 0; arm < syntax.childCount(node); arm += 1) {
        const member = syntax.child(node, arm);
        const type = annotations.get(member);
        if (type === null) continue;
        if (requirements.value(types, type, armPosition, reports, syntax.span(member))) items.append(type);
        if (reports.stopped()) return null;
    }
    if (items.count() !== syntax.childCount(node)) return null;
    return items.count() === 1 ? items.at(0) : types.union(items, reports, syntax.span(node));
}

function resolve(syntax: Syntax, bindings: Bindings, node: NodeId, types: mut<Types>, annotations: mut<Annotations>,
    items: mut<TypeList>, requirements: mut<ValueRequirements>, reports: mut<Reports>): TypeId | null {
    const kind = syntax.kind(node);
    if (kind.same(formVoidType)) return types.primitive(kindVoid);
    if (kind.same(formBooleanType)) return types.primitive(kindBoolean);
    if (kind.same(formStringType)) return types.primitive(kindString);
    if (kind.same(formNeverType)) return types.primitive(kindNever);
    if (kind.same(formNullType) || kind.same(formUndefinedType)) return types.primitive(kindAbsence);
    if (kind.same(formGroupedType)) return annotations.get(syntax.child(node, 0));
    if (kind.same(formReceiverParameter) || kind.same(formArrowParameter) || kind.same(formParameter) || kind.same(formSignatureInput)) {
        const annotation = syntax.child(node, 1);
        const type = annotations.get(annotation);
        if (type === null) return null;
        if (!requirements.value(types, type, inputPosition, reports, syntax.span(annotation))) return null;
        annotations.assign(syntax.child(node, 0), type);
        return type;
    }
    if (kind.same(formFunctionType)) return callable(syntax, bindings, node, types, annotations, reports, null);
    if (kind.same(formUnionType)) return union(syntax, node, types, annotations, items, requirements, reports);
    throw new Error("Unexpected type syntax");
}

class AnnotationRole implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Invalid annotation role");
        this.code = code;
    }

    local(): boolean { return this.code === 0; }
    pattern(): boolean { return this.code === 1; }
}

const localRole = new AnnotationRole(0);
const patternRole = new AnnotationRole(1);
const argumentRole = new AnnotationRole(2);

export class BodyAnnotation implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly root: NodeId;
    readonly end: uint32;
    readonly self: TypeId | null;
    readonly role: AnnotationRole;
    readonly direct: NodeId | null;
    readonly first: uint32;
    readonly count: uint32;

    constructor(position: uint32, root: NodeId, end: uint32, self: TypeId | null, role: AnnotationRole,
        direct: NodeId | null, first: uint32, count: uint32) {
        this.position = position;
        this.root = root;
        this.end = end;
        this.self = self;
        this.role = role;
        this.direct = direct;
        this.first = first;
        this.count = count;
    }
}

class SignatureWork {
    delayed: List<BodyAnnotation>;
    byRoot: PairIndex;
    active: Uint32Vector;
    inputs: NodeList;
    items: TypeList;
    substitutions: Substitutions;
    kinds: Kinds;

    constructor(nodes: uint32) {
        this.delayed = createList<BodyAnnotation>();
        this.byRoot = new PairIndex();
        this.active = new Uint32Vector(nodes);
        this.inputs = new NodeList();
        this.items = new TypeList();
        this.substitutions = new Substitutions(new ValueRequirements());
        this.kinds = new Kinds();
    }
}

export class SignatureFormation {
    annotations: Annotations;
    private pending: SignatureWork | null;

    constructor(nodes: uint32) {
        this.annotations = new Annotations(nodes);
        this.pending = new SignatureWork(nodes);
    }

    work(): borrow<SignatureWork> {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending;
    }

    editWork(this: mut<SignatureFormation>): mut<SignatureWork> {
        if (this.pending === null) throw new Error("Signature formation already closed");
        return this.pending;
    }

    requireOpen(): void {
        if (this.pending === null) throw new Error("Signature formation already closed");
    }

    close(this: mut<SignatureFormation>): void {
        this.requireOpen();
        this.pending = null;
    }

    hasDeferred(): boolean { return rowCount(this.work().delayed) !== 0; }

    deferred(root: NodeId): BodyAnnotation | null {
        const work: borrow<SignatureWork> = this.work();
        const index = work.byRoot.lookup(root.index(), 0);
        return index === null ? null : rowAt(work.delayed, index);
    }

    input(range: BodyAnnotation, slot: uint32): NodeId {
        if (slot >= range.count) invalidRange("Invalid annotation input");
        return this.work().inputs.at(range.first + slot);
    }

    mark(): uint32 { return this.work().active.count(); }

    rewind(this: mut<SignatureFormation>, mark: uint32): void {
        if (this.pending === null) throw new Error("Signature formation already closed");
        while (this.pending.active.count() > mark) {
            const range = rowAt(this.pending.delayed, this.pending.active.pop());
            this.annotations.forget(range.root.index(), range.end);
        }
    }

    open(this: mut<SignatureFormation>, range: BodyAnnotation): void {
        this.editWork().active.append(range.position);
    }

    binders(this: mut<SignatureFormation>, syntax: Syntax, definition: NodeId, id: DeclarationId,
        types: mut<Types>): void {
        const list = syntax.typeParameters(definition);
        if (list === null) return;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const binder = syntax.child(list, slot);
            const parameter = types.parameter(id, slot);
            this.annotations.assign(binder, parameter);
            this.annotations.assign(syntax.child(binder, 0), parameter);
        }
    }

    declareKinds(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const list = syntax.typeParameters(bindings.definition(id));
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const bound = bindings.staticBound(syntax.child(list, slot));
            if (bound === null) continue;
            const argument = syntax.childCount(bound) === 2 ? syntax.child(bound, 1) : null;
            if (argument !== null && !syntax.staticLiteral(argument)) {
                if (!this.resolveRange(syntax, bindings, types, argument.index(), syntax.subtreeEnd(bound), null, reports, null,
                    null)) return false;
                const domain = this.annotations.get(argument);
                if (domain !== null) {
                    const kind = types.kind(domain);
                    if (atomicDomain(kind)) {
                        types.declareStatic(id, slot, domain);
                        continue;
                    }
                }
            }
            if (!reports.report(Finding.kindBound(syntax.span(bound)))) return false;
        }
        return this.editWork().kinds.declare(syntax, bindings, types, id, reports);
    }

    declareAggregate(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, definition: NodeId, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const contract = syntax.kind(definition).same(formInterface);
        if (contract) {
            this.annotations.assign(definition, types.declareSelf(id));
            const end = syntax.subtreeEnd(definition);
            if (!reports.admitWork(chargeHeaders.work, end - definition.index(), syntax.span(definition))) return false;
            for (let index = id.index() + 1; index < bindings.count() && syntax.belongsTo(index, id.index()); index += 1) {
                const method = syntax.definition(index);
                if (syntax.typeParameterCount(method) !== 0) return true;
                const receiver = syntax.receiver(method);
                const start = receiver === null ? method.index() : syntax.subtreeEnd(receiver);
                const limit = syntax.subtreeEnd(method);
                for (let position = start; position < limit; position += 1) {
                    const node = new NodeId(position);
                    if (syntax.kind(node).same(formSelfType) && !bindings.originTerm(node)) return true;
                }
            }
        }
        this.pending.items.clear();
        const arity = syntax.typeParameterCount(definition);
        for (let slot: uint32 = 0; slot < arity; slot += 1) this.pending.items.append(types.parameter(id, slot));
        const template = types.nominal(id, this.pending.items, contract ? kindInterface : kindNominal);
        if (contract) this.annotations.declareInterface(id, template);
        else this.annotations.assign(definition, template);
        return true;
    }

    private constructorArgument(syntax: Syntax, bindings: Bindings, types: mut<Types>, node: NodeId,
        binder: NodeId, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const target = bindings.sourceType(node);
        const formal = this.annotations.get(binder);
        if (formal === null || !bindings.hasType(node)) return null;
        const expected = types.constructorArity(formal);
        let arity: uint32 = 0;
        if (target !== null) {
            const template = this.annotations.get(target.site);
            if (template === null) return null;
            if (target.position !== null) {
                arity = types.constructorArity(template);
                if (arity === expected) return template;
            } else if (!syntax.kind(target.site).same(formInterface) && this.pending.kinds.unrestricted(target.owner)
                && !types.kind(template).same(kindVoid)) {
                arity = syntax.typeParameterCount(target.site);
                if (arity === expected) return types.constructorType(target.owner, arity, template);
            }
        }
        reports.report(Finding.kindArgument(syntax.span(node), syntax.span(binder), expected, arity));
        return null;
    }

    private standard(this: mut<SignatureFormation>, syntax: Syntax, node: NodeId, head: NodeId, target: CoreDeclaration,
        types: mut<Types>, application: boolean, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        if (target.isComptimeOperation() || target.isConstructorBound() || target.isCapability()) {
            reports.report(Finding.capability(issueCAP01, syntax.span(head), null));
            return null;
        }
        if (application && this.annotations.loans.permits(syntax, node)) {
            const referent = syntax.child(node, 1);
            const type = this.annotations.get(referent);
            if (type === null || !this.pending.substitutions.requirements().value(types, type, inputPosition, reports, syntax.span(referent))) return null;
            return type;
        }
        if (target.isOriginContract() || target.isBorrowAccess() || target.isMutableAccess() || target.isOwnedAccess()) {
            if (!application || syntax.childCount(node) !== 2 || target.isBorrowAccess() || target.isOriginContract() || !this.annotations.permits(node, target.isMutableAccess())) {
                reports.report(Finding.simple(issueSIG08, syntax.span(node)));
                return null;
            }
            return this.annotations.get(syntax.child(node, 1));
        }
        if (target.isScalar()) {
            if (!application) return types.primitive(target.domain().kind);
            reports.report(Finding.notConstructor(syntax.span(head), null));
            return null;
        }
        if (target.isCollection() || target.isResource()) {
            const count: uint32 = application ? syntax.childCount(node) - 1 : 0;
            if (count !== target.arity()) {
                reports.report(Finding.arity(syntax.span(node), null, target.arity(), count));
                return null;
            }
            this.pending.items.clear();
            for (let index: uint32 = 1; index <= count; index += 1) {
                const argument = syntax.child(node, index);
                const actual = this.annotations.get(argument);
                if (actual === null) return null;
                if (target.name === "Atomic" && !types.kind(actual).same(kindWildcard) && !atomicDomain(types.kind(actual))) {
                    reports.report(Finding.resource(issueRESOURCE01, syntax.span(argument), syntax.span(head)));
                    return null;
                }
                if ((target.isCollection() ? index !== count : target.name !== "Task") && !this.pending.substitutions.requirements().value(types, actual, inputPosition, reports, syntax.span(argument))) return null;
                this.pending.items.append(actual);
            }
            return types.library(target.library(), this.pending.items);
        }
        throw new Error("Unknown standard type");
    }

    private named(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, node: NodeId,
        types: mut<Types>, directInput: boolean, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        if (bindings.wildcardOwner(node) !== null) return types.wildcard();
        const expected = this.pending.kinds.binder(node);
        if (expected !== null) return this.constructorArgument(syntax, bindings, types, node, expected, reports);
        const application = syntax.kind(node).same(formTypeApplication);
        const head = application ? syntax.child(node, 0) : node;
        const hasValue = directInput && !application && bindings.inputSource(node) !== null;
        const target = bindings.sourceType(head);
        if (target === null) {
            const role = bindings.coreType(head);
            if (role === null || (hasValue && !role.isScalar())) return null;
            return this.standard(syntax, node, head, role, types, application, reports);
        }
        const contract = syntax.kind(target.site).same(formInterface);
        if (hasValue && contract) return null;
        const value = contract ? this.annotations.interfaceType(target.owner) : null;
        const declared = syntax.span(syntax.definitionName(target.site));
        if (contract && value === null) {
            reports.report(Finding.capability(issueCAP01, syntax.span(head), declared));
            return null;
        }
        if (target.position !== null && bindings.staticBound(target.site) !== null
            && !directInput && this.pending.kinds.staticBinder(node) === null) {
            reports.report(Finding.staticArgument(syntax.span(node), declared));
            return null;
        }
        const supplied: uint32 = application ? syntax.childCount(node) - 1 : 0;
        const required = target.position === null
            ? syntax.typeParameterCount(target.site) : types.binderArity(target.owner, target.position);
        if (required === 0 && application) {
            reports.report(Finding.notConstructor(syntax.span(head), declared));
            return null;
        }
        if (!contract && directInput && required > 0 && !application) {
            const template = this.annotations.get(target.site);
            if (template === null) return null;
            if (target.position !== null) return template;
            if (this.pending.kinds.unrestricted(target.owner) && !types.kind(template).same(kindVoid)) {
                return types.constructorType(target.owner, required, template);
            }
            if (!hasValue) reports.report(Finding.kindArgument(syntax.span(node), declared, required, 0));
            return null;
        }
        if (required !== supplied) {
            reports.report(Finding.arity(syntax.span(node), declared, required, supplied));
            return null;
        }
        const template = value ?? this.annotations.get(target.site);
        if (template === null || !application) return template;
        this.pending.items.clear();
        for (let position: uint32 = 0; position < supplied; position += 1) {
            const actual = this.annotations.get(syntax.child(node, position + 1));
            if (actual === null) return null;
            this.pending.items.append(actual);
        }
        if (target.position !== null) {
            if (!reports.admitWork(chargeSubstitution, supplied, syntax.span(node))) return null;
            for (let index: uint32 = 0; index < supplied; index += 1) {
                const site = syntax.span(syntax.child(node, index + 1));
                if (!this.pending.substitutions.requirements().value(types, this.pending.items.at(index), inputPosition, reports, site)) return null;
            }
            return types.application(template, this.pending.items);
        }
        return this.pending.substitutions.apply(types, target.owner, template, this.pending.items, reports, syntax.span(node));
    }

    private resolveRange(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, types: mut<Types>,
        start: uint32, end: uint32, self: TypeId | null, reports: mut<Reports>, direct: NodeId | null,
        role: AnnotationRole | null): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        if (role !== null && role.local()) this.annotations.loans.authorize(syntax, bindings, new NodeId(start), false);
        const first = this.pending.inputs.count();
        for (let index = start; index < end; index += 1) {
            const input = new NodeId(index);
            if (bindings.originTerm(input)) continue;
            const form = syntax.kind(input);
            if (role !== null && form.same(formTypeName) && bindings.staticInput(input) !== null) {
                this.pending.inputs.append(input);
            } else if (form.same(formParameter) || form.same(formArrowParameter)
                || form.same(formReceiverParameter) || form.same(formSignatureInput)) {
                this.annotations.authorize(syntax, bindings, input);
            } else if (form.same(formFunctionType)) {
                this.annotations.loans.authorize(syntax, bindings, syntax.result(input), true);
            } else if (form.same(formTypeApplication)) {
                const family = bindings.sourceType(syntax.child(input, 0));
                if (family !== null && family.position === null
                    && !this.pending.kinds.expect(syntax, types, input, family.owner, reports)) return false;
            }
        }
        const count = this.pending.inputs.count() - first;
        if (count === 0) return this.formRange(syntax, bindings, types, start, end, self, reports, direct, role);
        if (role === null) throw new Error("Missing delayed annotation role");
        const position = rowCount(this.pending.delayed);
        const range = new BodyAnnotation(position, new NodeId(start), end, self, role, direct, first, count);
        if (this.pending.byRoot.insert(start, 0, position) !== null) throw new Error("Duplicate delayed annotation");
        appendRow(this.pending.delayed, range);
        return true;
    }

    resume(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, types: mut<Types>, range: BodyAnnotation,
        reports: mut<Reports>): boolean {
        return this.formRange(syntax, bindings, types, range.root.index(), range.end, range.self, reports, range.direct, range.role);
    }

    private formRange(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, types: mut<Types>,
        start: uint32, end: uint32, self: TypeId | null, reports: mut<Reports>, direct: NodeId | null,
        role: AnnotationRole | null): boolean {
        for (let after = end; after > start; after -= 1) {
            if (this.pending === null) throw new Error("Signature formation already closed");
            const node = new NodeId(after - 1);
            if (bindings.originTerm(node)) continue;
            const kind = syntax.kind(node);
            if (kind.same(formBindingName) || kind.same(formReceiverName) || kind.same(formTypeHead) || kind.same(formMagnitude)) continue;
            const input = bindings.extentArgument(node) ? extentInput : this.pending.kinds.staticBinder(node);
            if (input !== null) {
                if (this.annotations.get(node) !== null) continue;
                if (bindings.wildcardOwner(node) !== null) {
                    this.annotations.assign(node, types.wildcard());
                    continue;
                }
                const domain = this.annotations.inputDomain(types, input);
                if (domain === null) throw new Error("Missing static domain");
                const target = kind.same(formTypeName) ? bindings.sourceType(node) : null;
                const term = syntax.staticLiteral(node) ? staticLiteral(syntax, types, node, domain, reports)
                    : target !== null && target.position !== null ? this.annotations.get(target.site) : null;
                if (reports.stopped()) return false;
                if (term !== null && sameTypeId(types.staticDomain(term), domain)) this.annotations.assign(node, term);
                else if (!reports.report(Finding.staticArgument(syntax.span(node), input.binder === null ? null : syntax.span(input.binder)))) return false;
                continue;
            }
            if (syntax.staticLiteral(node)) {
                if ((direct === null || direct.index() !== node.index()) && !reports.report(Finding.staticArgument(syntax.span(node), null))) return false;
                continue;
            }
            if (kind.same(formSelfType)) {
                if (self !== null) this.annotations.assign(node, self);
                else if (!reports.report(Finding.simple(issueSIG09, syntax.span(node)))) return false;
                continue;
            }
            const type = kind.same(formTypeName) || kind.same(formTypeApplication)
                ? this.named(syntax, bindings, node, types, direct !== null && direct.index() === node.index(), reports)
                : resolve(syntax, bindings, node, types, this.annotations, this.pending.items, this.pending.substitutions.requirements(), reports);
            if (reports.stopped()) return false;
            if (type !== null) this.annotations.assign(node, type);
        }
        if (role !== null && (role.local() || role.pattern())) {
            const site = new NodeId(start);
            const type = this.annotations.get(site);
            if (type !== null && (role.local() || types.kind(type).same(kindVariable))) {
                this.editWork().substitutions.requirements().value(types, type, role.local() ? storagePosition : inputPosition, reports, syntax.span(site));
                if (reports.stopped()) return false;
            }
        }
        return true;
    }

    constraintArguments(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, types: mut<Types>,
        claim: NodeId, self: TypeId | null, reports: mut<Reports>): TypeList | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        let argumentsList = new TypeList();
        if (!syntax.kind(claim).same(formTypeApplication)) return move(argumentsList);
        const contract = bindings.sourceType(syntax.child(claim, 0));
        if (contract === null) throw new Error("Missing source constraint");
        if (!this.pending.kinds.expect(syntax, types, claim, contract.owner, reports)) return null;
        const first = syntax.child(claim, 1);
        if (!this.resolveRange(syntax, bindings, types, first.index(), syntax.subtreeEnd(claim), self, reports, null, null)) return null;
        for (let slot: uint32 = 1; slot < syntax.childCount(claim); slot += 1) {
            const actual = this.annotations.get(syntax.child(claim, slot));
            if (actual === null) return null;
            argumentsList.append(actual);
        }
        return move(argumentsList);
    }

    private bodyAnnotations(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, self: TypeId | null, start: uint32, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const limit = bindings.extent(id);
        let pattern: NodeId | null = null;
        for (let position = start; position < limit; position += 1) {
            const target = new NodeId(position);
            const form = syntax.kind(target);
            if (form.same(formCall) && syntax.typeArguments(target) !== null) {
                const name = syntax.ungroup(syntax.child(target, 0));
                if (syntax.kind(name).same(formValueName)) {
                    const value = bindings.coreValue(bindings.callTarget(id, target));
                    if (value !== null && value.isPatternOperation()) pattern = syntax.typeArguments(target);
                }
            }
            if (form.same(formArrow)) {
                for (let slot: uint32 = 0; slot < syntax.parameterCount(target); slot += 1) {
                    const parameter = syntax.parameter(target, slot);
                    if (syntax.localType(parameter) !== null && !this.resolveRange(syntax, bindings, types,
                        parameter.index(), syntax.subtreeEnd(parameter), self, reports, null, argumentRole)) return false;
                }
                const result = syntax.arrowResult(target);
                if (result !== null) this.annotations.loans.authorize(syntax, bindings, result, true);
                if (result !== null && !this.resolveRange(syntax, bindings, types,
                    result.index(), syntax.subtreeEnd(result), self, reports, null, argumentRole)) return false;
                position = syntax.arrowBody(target).index() - 1;
                continue;
            }
            if (form.same(formLet) || form.same(formConst) || form.same(formUninitializedLet)) {
                const annotation = syntax.localType(target);
                if (annotation === null) continue;
                const after = syntax.subtreeEnd(annotation);
                if (!this.resolveRange(syntax, bindings, types, annotation.index(), after, self, reports, null, localRole)) return false;
                position = after - 1;
                continue;
            }
            if (!form.same(formTypeArguments) && (!form.same(formConstructorTarget) || syntax.childCount(target) < 2)) continue;
            if (form.same(formConstructorTarget)) {
                const value = bindings.expressionValue(id, syntax.child(target, 0));
                const declared = value === null ? null : value.classOwner();
                if (declared !== null && !this.editWork().kinds.expect(syntax, types, target, declared, reports)) return false;
            }
            const first: uint32 = form.same(formTypeArguments) ? 0 : 1;
            for (let slot: uint32 = first; slot < syntax.childCount(target); slot += 1) {
                const argument = syntax.child(target, slot);
                let direct = argument;
                while (syntax.kind(direct).same(formGroupedType)) direct = syntax.child(direct, 0);
                const after = syntax.subtreeEnd(argument);
                if (!this.resolveRange(syntax, bindings, types, argument.index(), after, self, reports,
                    form.same(formTypeArguments) && (pattern === null || pattern.index() !== target.index())
                        && (argument.index() === direct.index() || !syntax.staticLiteral(direct)) ? direct : null,
                    pattern !== null && pattern.index() === target.index() ? patternRole : argumentRole)) return false;
                position = after - 1;
            }
        }
        return true;
    }

    header(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const definition = bindings.definition(id);
        const kind = syntax.kind(definition);
        const parent = bindings.parent(id);
        const self = parent === null || kind.same(formStaticMethod) ? null : this.annotations.get(bindings.definition(parent));
        if (kind.same(formField) || kind.same(formModuleConstant)) {
            const constant = kind.same(formModuleConstant);
            const end = constant ? syntax.constantValue(definition).index() : bindings.extent(id);
            if (constant && !this.bodyAnnotations(syntax, bindings, id, types, null, end, reports)) return null;
            const annotation = constant ? syntax.localType(definition) : syntax.fieldType(definition);
            if (annotation === null) return null;
            if (!constant && parent !== null && this.annotations.loans.permits(syntax, conventionRoot(syntax, annotation))
                && (bindings.initializer(parent) === null || bindings.hasReferenceDecorator(parent))) {
                reports.report(Finding.access(issueORIGIN01, syntax.span(annotation), syntax.span(bindings.nameNode(parent))));
                return null;
            }
            if (!this.resolveRange(syntax, bindings, types, annotation.index(), end, self, reports, null, null)) return null;
            const type = this.annotations.get(annotation);
            if (type === null || !this.editWork().substitutions.requirements().value(types, type, storagePosition, reports, syntax.span(annotation))) return null;
            this.annotations.assign(definition, type);
            this.annotations.assign(bindings.nameNode(id), type);
            return type;
        }
        const receiver = syntax.receiver(definition);
        const alias = kind.same(formTypeAlias);
        const start = alias ? syntax.aliasTarget(definition).index()
            : receiver !== null ? receiver.index()
            : syntax.parameterCount(definition) > 0 ? syntax.parameter(definition, 0).index()
            : kind.same(formConstructor) ? syntax.body(definition).index() : syntax.result(definition).index();
        const bodyless = alias || kind.same(formRequirement) || kind.same(formExternalFunction);
        if (!alias && !kind.same(formConstructor)) this.annotations.loans.authorize(syntax, bindings, syntax.result(definition), true);
        const end = bodyless ? bindings.extent(id) : syntax.body(definition).index();
        if (!this.resolveRange(syntax, bindings, types, start, end, self, reports, null, null)) return null;
        if (!bodyless && !this.bodyAnnotations(syntax, bindings, id, types, self, end + 1, reports)) return null;
        if (receiver !== null) {
            if (parent === null) throw new Error("Missing method owner");
            const actual = this.annotations.get(receiver);
            if (actual === null) return null;
            if (self === null || actual.index() !== self.index()) {
                reports.report(Finding.member(issueSIG07, syntax.span(receiver), syntax.span(bindings.nameNode(parent))));
                return null;
            }
        }
        const result = alias ? this.annotations.get(syntax.aliasTarget(definition))
            : callable(syntax, bindings, definition, types, this.annotations, reports, parent);
        if (result !== null) this.annotations.assign(definition, result);
        return result;
    }
}
