import { sameTypeId, type TypeId, type TypeRow, type TypeList } from "../types/type-rows.js";
import { is, move, Error, invalidRange, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../platform/core.js";
import { type ClassValue, type TypeBinder, type DeclaredType, typeSource, extentInput } from "../names/symbol.js";
import { Kind, libraryKind, scalarDomain, atomicDomain, kindInterface, kindNominal, kindVariable, kindVoid,
    kindWildcard } from "../types/domains.js";
import { libraryAtomic, libraryTask } from "../names/standard.js";
import { legacyAliasTarget, legacyArrowBody, legacyArrowResult, legacyBody, legacyConstantValue,
    legacyDefinitionName, legacyFieldType, legacyKind, legacyLocalType, legacyParameter,
    legacyParameterCount, legacyReceiver, legacyResult, legacyStaticLiteral, legacyTypeArguments,
    legacyTypeParameterCount, legacyTypeParameters, legacyUngroup, formArrow, formArrowParameter,
    formBindingName, formCall, formConst, formConstructor, formConstructorTarget, formExternalFunction,
    formField, formFunctionType, formGroupedType, formInterface, formLet, formMagnitude, formModuleConstant,
    formParameter, formReceiverName, formReceiverParameter, formRequirement, formSelfType,
    formSignatureInput, formStaticMethod, formTypeAlias, formTypeApplication, formTypeArguments,
    formTypeHead, formTypeName, formUninitializedLet, formValueName } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeHeaders, chargeSubstitution } from "../diagnostics/dimensions.js";
import { issueCAP01, issueKIND01, issueKIND02, issueKIND03, issueORIGIN01, issueRESOURCE01, issueSIG03,
    issueSIG04, issueSIG07, issueSIG08, issueSIG09 } from "../diagnostics/codes.js";
import type { CoreDeclaration } from "../names/core.js";
import { type NodeList } from "../syntax/node.js";
import { conventionRoot } from "./origins.js";
import { staticLiteral } from "./static.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { Kinds } from "./kinds.js";
import { inputPosition, storagePosition, ValueRequirements } from "../types/requirements.js";
import { Substitutions } from "../types/substitution.js";
import { Annotations, callable, resolve } from "./type-syntax.js";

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
        this.inputs = new IdList<Node>();
        this.items = new IdList<TypeRow>();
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
        const index = work.byRoot.lookup(root.position, 0);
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
            this.annotations.forget(range.root.position, range.end);
        }
    }

    open(this: mut<SignatureFormation>, range: BodyAnnotation): void {
        this.editWork().active.append(range.position);
    }

    binders(this: mut<SignatureFormation>, syntax: Syntax, definition: NodeId, id: DeclarationId,
        types: mut<Types>): void {
        const list = legacyTypeParameters(syntax, definition);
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
        const list = legacyTypeParameters(syntax, bindings.definition(id));
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const bound = bindings.staticBound(syntax.child(list, slot));
            if (bound === null) continue;
            const argument = syntax.childCount(bound) === 2 ? syntax.child(bound, 1) : null;
            if (argument !== null && !legacyStaticLiteral(syntax, argument)) {
                if (!this.resolveRange(syntax, bindings, types, argument.position, syntax.subtreeEnd(bound), null, reports, null,
                    null)) return false;
                const domain = this.annotations.get(argument);
                if (domain !== null) {
                    const kind = types.kind(domain);
                    if (atomicDomain(kind)) {
                        types.bounds.declareStatic(id, slot, domain);
                        continue;
                    }
                }
            }
            if (!reports.report(Finding.plain(issueKIND01, syntax.span(bound), null))) return false;
        }
        return this.editWork().kinds.declare(syntax, bindings, types, id, reports);
    }

    declareAggregate(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, definition: NodeId, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const contract = legacyKind(syntax, definition).same(formInterface);
        if (contract) {
            this.annotations.assign(definition, types.declareSelf(id));
            const end = syntax.subtreeEnd(definition);
            if (!reports.admitWork(chargeHeaders, end - definition.position, syntax.span(definition))) return false;
            for (let index = id.position + 1; index < bindings.count() && syntax.belongsTo(index, id.position); index += 1) {
                const method = syntax.definition(index);
                if (legacyTypeParameterCount(syntax, method) !== 0) return true;
                const receiver = legacyReceiver(syntax, method);
                const start = receiver === null ? method.position : syntax.subtreeEnd(receiver);
                const limit = syntax.subtreeEnd(method);
                for (let position = start; position < limit; position += 1) {
                    const node = new Id<Node>(position);
                    if (legacyKind(syntax, node).same(formSelfType) && !bindings.originTerm(node)) return true;
                }
            }
        }
        this.pending.items.clear();
        const arity = legacyTypeParameterCount(syntax, definition);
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
            const template = this.annotations.get(typeSource(target).site);
            if (template === null) return null;
            if (is<TypeBinder>(target)) {
                arity = types.constructorArity(template);
                if (arity === expected) return template;
            } else if (!legacyKind(syntax, typeSource(target).site).same(formInterface) && this.pending.kinds.unrestricted(typeSource(target).owner)
                && !types.kind(template).same(kindVoid)) {
                arity = legacyTypeParameterCount(syntax, typeSource(target).site);
                if (arity === expected) return types.constructorType(typeSource(target).owner, arity, template);
            }
        }
        reports.report(Finding.difference(issueKIND02, syntax.span(node), syntax.span(binder), expected, arity));
        return null;
    }

    private standard(this: mut<SignatureFormation>, syntax: Syntax, node: NodeId, head: NodeId, target: CoreDeclaration,
        types: mut<Types>, application: boolean, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        if (target.isComptimeOperation() || target.isConstructorBound() || target.isCapability()) {
            reports.report(Finding.plain(issueCAP01, syntax.span(head), null));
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
                reports.report(Finding.plain(issueSIG08, syntax.span(node), null));
                return null;
            }
            return this.annotations.get(syntax.child(node, 1));
        }
        if (target.isScalar()) {
            if (!application) return types.primitive(new Kind(scalarDomain(target)));
            reports.report(Finding.difference(issueSIG04, syntax.span(head), null, "TypeConstructor", "Type"));
            return null;
        }
        if (target.isCollection() || target.isResource()) {
            const count: uint32 = application ? syntax.childCount(node) - 1 : 0;
            if (count !== target.arity()) {
                reports.report(Finding.difference(issueSIG03, syntax.span(node), null, target.arity(), count));
                return null;
            }
            this.pending.items.clear();
            for (let index: uint32 = 1; index <= count; index += 1) {
                const argument = syntax.child(node, index);
                const actual = this.annotations.get(argument);
                if (actual === null) return null;
                if (target.denotes(libraryAtomic) && !types.kind(actual).same(kindWildcard) && !atomicDomain(types.kind(actual))) {
                    reports.report(Finding.plain(issueRESOURCE01, syntax.span(argument), syntax.span(head)));
                    return null;
                }
                if ((target.isCollection() ? index !== count : !target.denotes(libraryTask)) && !this.pending.substitutions.requirements().value(types, actual, inputPosition, reports, syntax.span(argument))) return null;
                this.pending.items.append(actual);
            }
            return types.library(libraryKind(target), this.pending.items);
        }
        throw new Error("Unknown standard type");
    }

    private named(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, node: NodeId,
        types: mut<Types>, directInput: boolean, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        if (bindings.wildcardOwner(node) !== null) return types.wildcard();
        const expected = this.pending.kinds.binder(node);
        if (expected !== null) return this.constructorArgument(syntax, bindings, types, node, expected, reports);
        const application = legacyKind(syntax, node).same(formTypeApplication);
        const head = application ? syntax.child(node, 0) : node;
        const hasValue = directInput && !application && bindings.inputSource(node) !== null;
        const target = bindings.sourceType(head);
        if (target === null) {
            const role = bindings.coreType(head);
            if (role === null || (hasValue && !role.isScalar())) return null;
            return this.standard(syntax, node, head, role, types, application, reports);
        }
        const contract = legacyKind(syntax, typeSource(target).site).same(formInterface);
        if (hasValue && contract) return null;
        const value = contract ? this.annotations.interfaceType(typeSource(target).owner) : null;
        const declared = syntax.span(legacyDefinitionName(syntax, typeSource(target).site));
        if (contract && value === null) {
            reports.report(Finding.plain(issueCAP01, syntax.span(head), declared));
            return null;
        }
        if (is<TypeBinder>(target) && bindings.staticBound(typeSource(target).site) !== null
            && !directInput && this.pending.kinds.staticBinder(node) === null) {
            reports.report(Finding.plain(issueKIND03, syntax.span(node), declared));
            return null;
        }
        const supplied: uint32 = application ? syntax.childCount(node) - 1 : 0;
        const required = is<DeclaredType>(target)
            ? legacyTypeParameterCount(syntax, typeSource(target).site) : types.bounds.binderArity(typeSource(target).owner, target.position);
        if (required === 0 && application) {
            reports.report(Finding.difference(issueSIG04, syntax.span(head), declared, "TypeConstructor", "Type"));
            return null;
        }
        if (!contract && directInput && required > 0 && !application) {
            const template = this.annotations.get(typeSource(target).site);
            if (template === null) return null;
            if (is<TypeBinder>(target)) return template;
            if (this.pending.kinds.unrestricted(typeSource(target).owner) && !types.kind(template).same(kindVoid)) {
                return types.constructorType(typeSource(target).owner, required, template);
            }
            if (!hasValue) reports.report(Finding.difference(issueKIND02, syntax.span(node), declared, required, 0));
            return null;
        }
        if (required !== supplied) {
            reports.report(Finding.difference(issueSIG03, syntax.span(node), declared, required, supplied));
            return null;
        }
        const template = value ?? this.annotations.get(typeSource(target).site);
        if (template === null || !application) return template;
        this.pending.items.clear();
        for (let position: uint32 = 0; position < supplied; position += 1) {
            const actual = this.annotations.get(syntax.child(node, position + 1));
            if (actual === null) return null;
            this.pending.items.append(actual);
        }
        if (is<TypeBinder>(target)) {
            if (!reports.admitWork(chargeSubstitution, supplied, syntax.span(node))) return null;
            for (let index: uint32 = 0; index < supplied; index += 1) {
                const site = syntax.span(syntax.child(node, index + 1));
                if (!this.pending.substitutions.requirements().value(types, this.pending.items.at(index), inputPosition, reports, site)) return null;
            }
            return types.application(template, this.pending.items);
        }
        return this.pending.substitutions.apply(types, typeSource(target).owner, template, this.pending.items, reports, syntax.span(node));
    }

    private resolveRange(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, types: mut<Types>,
        start: uint32, end: uint32, self: TypeId | null, reports: mut<Reports>, direct: NodeId | null,
        role: AnnotationRole | null): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        if (role !== null && role.local()) this.annotations.loans.authorize(syntax, bindings, new Id<Node>(start), false);
        const first = this.pending.inputs.count();
        for (let index = start; index < end; index += 1) {
            const input = new Id<Node>(index);
            if (bindings.originTerm(input)) continue;
            const form = legacyKind(syntax, input);
            if (role !== null && form.same(formTypeName) && bindings.staticInput(input) !== null) {
                this.pending.inputs.append(input);
            } else if (form.same(formParameter) || form.same(formArrowParameter)
                || form.same(formReceiverParameter) || form.same(formSignatureInput)) {
                this.annotations.authorize(syntax, bindings, input);
            } else if (form.same(formFunctionType)) {
                this.annotations.loans.authorize(syntax, bindings, legacyResult(syntax, input), true);
            } else if (form.same(formTypeApplication)) {
                const family = bindings.sourceType(syntax.child(input, 0));
                if (is<DeclaredType>(family)
                    && !this.pending.kinds.expect(syntax, types, input, family.owner, reports)) return false;
            }
        }
        const count = this.pending.inputs.count() - first;
        if (count === 0) return this.formRange(syntax, bindings, types, start, end, self, reports, direct, role);
        if (role === null) throw new Error("Missing delayed annotation role");
        const position = rowCount(this.pending.delayed);
        const range = new BodyAnnotation(position, new Id<Node>(start), end, self, role, direct, first, count);
        if (this.pending.byRoot.insert(start, 0, position) !== null) throw new Error("Duplicate delayed annotation");
        appendRow(this.pending.delayed, range);
        return true;
    }

    resume(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, types: mut<Types>, range: BodyAnnotation,
        reports: mut<Reports>): boolean {
        return this.formRange(syntax, bindings, types, range.root.position, range.end, range.self, reports, range.direct, range.role);
    }

    private formRange(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, types: mut<Types>,
        start: uint32, end: uint32, self: TypeId | null, reports: mut<Reports>, direct: NodeId | null,
        role: AnnotationRole | null): boolean {
        for (let after = end; after > start; after -= 1) {
            if (this.pending === null) throw new Error("Signature formation already closed");
            const node = new Id<Node>(after - 1);
            if (bindings.originTerm(node)) continue;
            const kind = legacyKind(syntax, node);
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
                const term = legacyStaticLiteral(syntax, node) ? staticLiteral(syntax, types, node, domain, reports)
                    : target !== null && is<TypeBinder>(target) ? this.annotations.get(typeSource(target).site) : null;
                if (reports.stopped()) return false;
                if (term !== null && sameTypeId(types.staticDomain(term), domain)) this.annotations.assign(node, term);
                else if (!reports.report(Finding.plain(issueKIND03,
                    syntax.span(node), input.binder === null ? null : syntax.span(input.binder)))) return false;
                continue;
            }
            if (legacyStaticLiteral(syntax, node)) {
                if ((direct === null || direct.position !== node.position) && !reports.report(Finding.plain(issueKIND03,
                    syntax.span(node), null))) return false;
                continue;
            }
            if (kind.same(formSelfType)) {
                if (self !== null) this.annotations.assign(node, self);
                else if (!reports.report(Finding.plain(issueSIG09, syntax.span(node), null))) return false;
                continue;
            }
            const type = kind.same(formTypeName) || kind.same(formTypeApplication)
                ? this.named(syntax, bindings, node, types, direct !== null && direct.position === node.position, reports)
                : resolve(syntax, bindings, node, types, this.annotations, this.pending.items, this.pending.substitutions.requirements(), reports);
            if (reports.stopped()) return false;
            if (type !== null) this.annotations.assign(node, type);
        }
        if (role !== null && (role.local() || role.pattern())) {
            const site = new Id<Node>(start);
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
        let argumentsList = new IdList<TypeRow>();
        if (!legacyKind(syntax, claim).same(formTypeApplication)) return move(argumentsList);
        const contract = bindings.sourceType(syntax.child(claim, 0));
        if (contract === null) throw new Error("Missing source constraint");
        if (!this.pending.kinds.expect(syntax, types, claim, typeSource(contract).owner, reports)) return null;
        const first = syntax.child(claim, 1);
        if (!this.resolveRange(syntax, bindings, types, first.position, syntax.subtreeEnd(claim), self, reports, null, null)) return null;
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
            const target = new Id<Node>(position);
            const form = legacyKind(syntax, target);
            if (form.same(formCall) && legacyTypeArguments(syntax, target) !== null) {
                const name = legacyUngroup(syntax, syntax.child(target, 0));
                if (legacyKind(syntax, name).same(formValueName)) {
                    const value = bindings.coreValue(bindings.callTarget(target));
                    if (value !== null && value.isPatternOperation()) pattern = legacyTypeArguments(syntax, target);
                }
            }
            if (form.same(formArrow)) {
                for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, target); slot += 1) {
                    const parameter = legacyParameter(syntax, target, slot);
                    if (legacyLocalType(syntax, parameter) !== null && !this.resolveRange(syntax, bindings, types,
                        parameter.position, syntax.subtreeEnd(parameter), self, reports, null, argumentRole)) return false;
                }
                const result = legacyArrowResult(syntax, target);
                if (result !== null) this.annotations.loans.authorize(syntax, bindings, result, true);
                if (result !== null && !this.resolveRange(syntax, bindings, types,
                    result.position, syntax.subtreeEnd(result), self, reports, null, argumentRole)) return false;
                position = legacyArrowBody(syntax, target).position - 1;
                continue;
            }
            if (form.same(formLet) || form.same(formConst) || form.same(formUninitializedLet)) {
                const annotation = legacyLocalType(syntax, target);
                if (annotation === null) continue;
                const after = syntax.subtreeEnd(annotation);
                if (!this.resolveRange(syntax, bindings, types, annotation.position, after, self, reports, null, localRole)) return false;
                position = after - 1;
                continue;
            }
            if (!form.same(formTypeArguments) && (!form.same(formConstructorTarget) || syntax.childCount(target) < 2)) continue;
            if (form.same(formConstructorTarget)) {
                const value = bindings.expressionValue(id, syntax.child(target, 0));
                const declared = is<ClassValue>(value) ? value.owner : null;
                if (declared !== null && !this.editWork().kinds.expect(syntax, types, target, declared, reports)) return false;
            }
            const first: uint32 = form.same(formTypeArguments) ? 0 : 1;
            for (let slot: uint32 = first; slot < syntax.childCount(target); slot += 1) {
                const argument = syntax.child(target, slot);
                let direct = argument;
                while (legacyKind(syntax, direct).same(formGroupedType)) direct = syntax.child(direct, 0);
                const after = syntax.subtreeEnd(argument);
                if (!this.resolveRange(syntax, bindings, types, argument.position, after, self, reports,
                    form.same(formTypeArguments) && (pattern === null || pattern.position !== target.position)
                        && (argument.position === direct.position || !legacyStaticLiteral(syntax, direct)) ? direct : null,
                    pattern !== null && pattern.position === target.position ? patternRole : argumentRole)) return false;
                position = after - 1;
            }
        }
        return true;
    }

    header(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const definition = bindings.definition(id);
        const kind = legacyKind(syntax, definition);
        const parent = bindings.parent(id);
        const self = parent === null || kind.same(formStaticMethod) ? null : this.annotations.get(bindings.definition(parent));
        if (kind.same(formField) || kind.same(formModuleConstant)) {
            const constant = kind.same(formModuleConstant);
            const end = constant ? legacyConstantValue(syntax, definition).position : bindings.extent(id);
            if (constant && !this.bodyAnnotations(syntax, bindings, id, types, null, end, reports)) return null;
            const annotation = constant ? legacyLocalType(syntax, definition) : legacyFieldType(syntax, definition);
            if (annotation === null) return null;
            if (!constant && parent !== null && this.annotations.loans.permits(syntax, conventionRoot(syntax, annotation))
                && (bindings.initializer(parent) === null || bindings.hasReferenceDecorator(parent))) {
                reports.report(Finding.plain(issueORIGIN01, syntax.span(annotation), syntax.span(bindings.nameNode(parent))));
                return null;
            }
            if (!this.resolveRange(syntax, bindings, types, annotation.position, end, self, reports, null, null)) return null;
            const type = this.annotations.get(annotation);
            if (type === null || !this.editWork().substitutions.requirements().value(types, type, storagePosition, reports, syntax.span(annotation))) return null;
            this.annotations.assign(definition, type);
            this.annotations.assign(bindings.nameNode(id), type);
            return type;
        }
        const receiver = legacyReceiver(syntax, definition);
        const alias = kind.same(formTypeAlias);
        const start = alias ? legacyAliasTarget(syntax, definition).position
            : receiver !== null ? receiver.position
            : legacyParameterCount(syntax, definition) > 0 ? legacyParameter(syntax, definition, 0).position
            : kind.same(formConstructor) ? legacyBody(syntax, definition).position : legacyResult(syntax, definition).position;
        const bodyless = alias || kind.same(formRequirement) || kind.same(formExternalFunction);
        if (!alias && !kind.same(formConstructor)) this.annotations.loans.authorize(syntax, bindings, legacyResult(syntax, definition), true);
        const end = bodyless ? bindings.extent(id) : legacyBody(syntax, definition).position;
        if (!this.resolveRange(syntax, bindings, types, start, end, self, reports, null, null)) return null;
        if (!bodyless && !this.bodyAnnotations(syntax, bindings, id, types, self, end + 1, reports)) return null;
        if (receiver !== null) {
            if (parent === null) throw new Error("Missing method owner");
            const actual = this.annotations.get(receiver);
            if (actual === null) return null;
            if (self === null || actual.position !== self.position) {
                reports.report(Finding.plain(issueSIG07, syntax.span(receiver), syntax.span(bindings.nameNode(parent))));
                return null;
            }
        }
        const result = alias ? this.annotations.get(legacyAliasTarget(syntax, definition))
            : callable(syntax, bindings, definition, types, this.annotations, reports, parent);
        if (result !== null) this.annotations.assign(definition, result);
        return result;
    }
}
