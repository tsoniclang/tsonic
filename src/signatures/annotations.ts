import { is, move, Error, type borrow, type mut, type uint32 } from "../platform/core.js";
import { Preparation, Requests, WrittenRange, type BodyAnnotation, argumentRole, localRole } from "./requests.js";
import { NamedTypes } from "./named-types.js";
import { isStaticLiteral, staticLiteral } from "./static.js";
import { type DeclarationId } from "../names/declaration.js";
import { Local, Uninitialized } from "../syntax/statement.js";
import { TypeApplication, TypeSequence } from "../syntax/type-syntax.js";
import { type Primitive, type StaticAtom, staticMagnitude, bindingNameRole, receiverNameRole, typeHeadName,
    typeNameRole, primitiveSelfType } from "../syntax/leaves.js";
import { Identifier } from "../syntax/production.js";
import { Arrow, Call } from "../syntax/expression.js";
import { routineStaticMethod, contractInterface, sequenceConstructorTarget, sequenceTypeArguments } from "../syntax/declaration-roles.js";
import { Contract as Aggregate, TypeAlias, ModuleConstant, Parameter, Routine, Field } from "../syntax/declaration.js";
import { bodyOf } from "../names/locals.js";
import { typeParameters, typeParameterCount, parameters as inputRange } from "../names/inputs.js";
import { sameTypeId, type TypeId, type TypeRow, type TypeList } from "../types/type-rows.js";
import { type ClassValue, type TypeBinder, typeSource, extentInput } from "../names/symbol.js";
import { atomicDomain, kindInterface, kindNominal, kindVariable } from "../types/domains.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import { issueKIND01, issueKIND03, issueORIGIN01, issueSIG07, issueSIG09 } from "../diagnostics/codes.js";
import type { CoreDeclaration } from "../names/core.js";
import { conventionRoot } from "./origins.js";
import type { Bindings } from "../names/scopes.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { Kinds } from "./kinds.js";
import { inputPosition, storagePosition, ValueRequirements } from "../types/requirements.js";
import { Substitutions } from "../types/substitution.js";
import { Annotations, callable, CallableSite, TypeReader } from "./type-syntax.js";

class SignatureWork {
    requests: Requests;
    items: TypeList;
    kinds: Kinds;

    constructor(nodes: uint32) {
        this.requests = new Requests(nodes);
        this.items = new IdList<TypeRow>();
        this.kinds = new Kinds();
    }
}

export class SignatureFormation {
    // Instance formation needs the same value requirements and substitution cache after the requests are closed.
    substitutions: Substitutions;
    annotations: Annotations;
    private pending: SignatureWork | null;

    constructor(nodes: uint32) {
        this.substitutions = new Substitutions(new ValueRequirements());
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

    requireClosed(): void {
        if (this.pending !== null) throw new Error("Unfinished declaration types");
    }

    close(this: mut<SignatureFormation>): void {
        this.requireOpen();
        this.pending = null;
    }

    mark(): uint32 { return this.work().requests.mark(); }

    rewind(this: mut<SignatureFormation>, mark: uint32): void {
        if (this.pending === null) throw new Error("Signature formation already closed");
        this.pending.requests.rewind(mark, this.annotations);
    }

    binders(this: mut<SignatureFormation>, syntax: Syntax, definition: NodeId, id: DeclarationId,
        types: mut<Types>): void {
        const list = typeParameters(syntax, definition);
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
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const bound = bindings.staticBound(syntax.child(list, slot));
            if (bound === null) continue;
            const argument = syntax.childCount(bound) === 2 ? syntax.child(bound, 1) : null;
            if (argument !== null && !isStaticLiteral(syntax, argument)) {
                if (!this.resolveRange(bindings, types,
                    new WrittenRange(argument.position, syntax.subtreeEnd(bound), null, null, null), reports)) return false;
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

    declareAggregate(this: mut<SignatureFormation>, bindings: Bindings, definition: NodeId, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const syntax = bindings.syntax();
        const aggregate = syntax.production(definition);
        if (!is<Aggregate>(aggregate)) throw new Error("Expected aggregate header");
        const contract = aggregate.role.same(contractInterface);
        if (contract) {
            this.annotations.assign(definition, types.declareSelf(id));
            const end = syntax.subtreeEnd(definition);
            if (!reports.admitWork(chargeHeaders, end - definition.position, syntax.span(definition))) return false;
            for (let index = id.position + 1; index < bindings.count() && syntax.belongsTo(index, id.position); index += 1) {
                const method = syntax.definition(index);
                if (typeParameterCount(syntax, method) !== 0) return true;
                const data = syntax.production(method);
                if (!is<Routine>(data)) throw new Error("Expected interface method");
                const receiver = data.parameters.receiver === null ? null : data.parameters.receiver.of(method);
                const start = receiver === null ? method.position : syntax.subtreeEnd(receiver);
                const limit = syntax.subtreeEnd(method);
                for (let position = start; position < limit; position += 1) {
                    const node = new Id<Node>(position);
                    const atom = syntax.production(node);
                    if (is<Primitive>(atom) && atom.same(primitiveSelfType) && !bindings.originTerm(node)) return true;
                }
            }
        }
        this.pending.items.clear();
        const arity = typeParameterCount(syntax, definition);
        for (let slot: uint32 = 0; slot < arity; slot += 1) this.pending.items.append(types.parameter(id, slot));
        const template = types.nominal(id, this.pending.items, contract ? kindInterface : kindNominal);
        if (contract) this.annotations.declareInterface(id, template);
        else this.annotations.assign(definition, template);
        return true;
    }

    private resolveRange(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>,
        written: WrittenRange, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const first = this.pending.requests.inputs.count();
        let preparation = new Preparation(bindings, this.annotations, this.pending.kinds);
        if (!preparation.prepare(written, types, this.pending.requests.inputs, reports)) return false;
        const count = this.pending.requests.inputs.count() - first;
        if (count === 0) return this.formRange(bindings, types, written, reports);
        this.pending.requests.delay(written, first, count);
        return true;
    }

    resume(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>, range: BodyAnnotation,
        reports: mut<Reports>): boolean {
        return this.formRange(bindings, types, range.written, reports);
    }

    private translate(this: mut<SignatureFormation>, bindings: Bindings, node: NodeId, types: mut<Types>,
        reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        let reader = new TypeReader(bindings, this.annotations, this.pending.items, this.substitutions.requirements());
        return reader.resolve(node, types, reports);
    }

    private named(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>, node: NodeId,
        direct: NodeId | null, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        let names = new NamedTypes(bindings, this.annotations, this.pending.kinds, this.substitutions, this.pending.items);
        return names.named(node, types, direct !== null && direct.same(node), reports);
    }

    private formRange(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>,
        written: WrittenRange, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const start = written.root.position;
        const end = written.end;
        const direct = written.direct;
        const self = written.self;
        const role = written.role;
        for (let after = end; after > start; after -= 1) {
            if (this.pending === null) throw new Error("Signature formation already closed");
            const node = new Id<Node>(after - 1);
            if (bindings.originTerm(node)) continue;
            const kind = syntax.production(node);
            if (is<Identifier>(kind) && (kind.role.same(bindingNameRole) || kind.role.same(receiverNameRole)
                || kind.role.same(typeHeadName))) continue;
            if (is<StaticAtom>(kind) && kind.same(staticMagnitude)) continue;
            const input = bindings.extentArgument(node) ? extentInput : this.pending.kinds.staticBinder(node);
            if (input !== null) {
                if (this.annotations.get(node) !== null) continue;
                if (bindings.wildcardOwner(node) !== null) {
                    this.annotations.assign(node, types.wildcard());
                    continue;
                }
                const domain = this.annotations.inputDomain(types, input);
                if (domain === null) throw new Error("Missing static domain");
                const target = (is<Identifier>(kind) && kind.role.same(typeNameRole)) ? bindings.sourceType(node) : null;
                const term = isStaticLiteral(syntax, node) ? staticLiteral(syntax, types, node, domain, reports)
                    : target !== null && is<TypeBinder>(target) ? this.annotations.get(typeSource(target).site) : null;
                if (reports.stopped()) return false;
                if (term !== null && sameTypeId(types.staticDomain(term), domain)) this.annotations.assign(node, term);
                else if (!reports.report(Finding.plain(issueKIND03,
                    syntax.span(node), input.binder === null ? null : syntax.span(input.binder)))) return false;
                continue;
            }
            if (isStaticLiteral(syntax, node)) {
                if ((direct === null || direct.position !== node.position) && !reports.report(Finding.plain(issueKIND03,
                    syntax.span(node), null))) return false;
                continue;
            }
            if ((is<Primitive>(kind) && kind.same(primitiveSelfType))) {
                if (self !== null) this.annotations.assign(node, self);
                else if (!reports.report(Finding.plain(issueSIG09, syntax.span(node), null))) return false;
                continue;
            }
            const type = (is<Identifier>(kind) && kind.role.same(typeNameRole)) || is<TypeApplication>(kind)
                ? this.named(bindings, types, node, direct, reports)
                : this.translate(bindings, node, types, reports);
            if (reports.stopped()) return false;
            if (type !== null) this.annotations.assign(node, type);
        }
        if (role !== null && (role.local() || role.pattern())) {
            const site = new Id<Node>(start);
            const type = this.annotations.get(site);
            if (type !== null && (role.local() || types.kind(type).same(kindVariable))) {
                this.substitutions.requirements().value(types, type, role.local() ? storagePosition : inputPosition, reports, syntax.span(site));
                if (reports.stopped()) return false;
            }
        }
        return true;
    }

    constraintArguments(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>,
        claim: NodeId, self: TypeId | null, reports: mut<Reports>): TypeList | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const syntax = bindings.syntax();
        let argumentsList = new IdList<TypeRow>();
        if (!is<TypeApplication>(syntax.production(claim))) return move(argumentsList);
        const contract = bindings.sourceType(syntax.child(claim, 0));
        if (contract === null) throw new Error("Missing source constraint");
        if (!this.pending.kinds.expect(syntax, types, claim, typeSource(contract).owner, reports)) return null;
        const first = syntax.child(claim, 1);
        if (!this.resolveRange(bindings, types,
            new WrittenRange(first.position, syntax.subtreeEnd(claim), self, null, null), reports)) return null;
        for (let slot: uint32 = 1; slot < syntax.childCount(claim); slot += 1) {
            const actual = this.annotations.get(syntax.child(claim, slot));
            if (actual === null) return null;
            argumentsList.append(actual);
        }
        return move(argumentsList);
    }

    private bodyAnnotations(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, body: WrittenRange, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const start = body.root.position;
        const self = body.self;
        if (this.pending === null) throw new Error("Signature formation already closed");
        const limit = body.end;
        let pattern: NodeId | null = null;
        for (let position = start; position < limit; position += 1) {
            const target = new Id<Node>(position);
            const form = syntax.production(target);
            if (is<Call>(form) && form.typeArguments !== null) {
                const value = bindings.callTarget(target);
                if (is<CoreDeclaration>(value) && value.isPatternOperation()) pattern = form.typeArguments.of(target);
            }
            if (is<Arrow>(form)) {
                for (let slot: uint32 = 0; slot < form.parameters.count; slot += 1) {
                    const parameter = syntax.child(target, form.parameters.first + slot);
                    const data = syntax.production(parameter);
                    if (!is<Parameter>(data)) throw new Error("Expected arrow parameter");
                    if (data.annotation !== null && !this.resolveRange(bindings, types,
                        new WrittenRange(parameter.position, syntax.subtreeEnd(parameter), self, null, argumentRole), reports)) return false;
                }
                const result = form.annotation === null ? null : form.annotation.of(target);
                if (result !== null) this.annotations.loans.authorize(syntax, bindings, result, true);
                if (result !== null && !this.resolveRange(bindings, types,
                    new WrittenRange(result.position, syntax.subtreeEnd(result), self, null, argumentRole), reports)) return false;
                position = form.body.of(target).position - 1;
                continue;
            }
            if (is<Local>(form) || is<Uninitialized>(form)) {
                const annotation = is<Uninitialized>(form) ? form.annotation.of(target)
                    : is<Local>(form) && form.annotation !== null ? form.annotation.of(target) : null;
                if (annotation === null) continue;
                const after = syntax.subtreeEnd(annotation);
                if (!this.resolveRange(bindings, types,
                    new WrittenRange(annotation.position, after, self, null, localRole), reports)) return false;
                position = after - 1;
                continue;
            }
            if (!is<TypeSequence>(form)) continue;
            if (!form.role.same(sequenceTypeArguments) && (!form.role.same(sequenceConstructorTarget)
                || syntax.childCount(target) < 2)) continue;
            if (form.role.same(sequenceConstructorTarget)) {
                const value = bindings.expressionValue(id, syntax.child(target, 0));
                const declared = is<ClassValue>(value) ? value.owner : null;
                if (declared !== null && !this.editWork().kinds.expect(syntax, types, target, declared, reports)) return false;
            }
            const first: uint32 = form.role.same(sequenceTypeArguments) ? 0 : 1;
            for (let slot: uint32 = first; slot < syntax.childCount(target); slot += 1) {
                const argument = syntax.child(target, slot);
                const written = WrittenRange.argument(syntax, argument, self, pattern !== null && pattern.same(target),
                    form.role.same(sequenceConstructorTarget));
                if (!this.resolveRange(bindings, types, written, reports)) return false;
                position = written.end - 1;
            }
        }
        return true;
    }

    header(this: mut<SignatureFormation>, syntax: Syntax, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): TypeId | null {
        if (this.pending === null) throw new Error("Signature formation already closed");
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        const parent = bindings.parent(id);
        const self = parent === null || (is<Routine>(kind) && kind.modifiers.role.same(routineStaticMethod)) ? null : this.annotations.get(bindings.definition(parent));
        if (is<Field>(kind) || is<ModuleConstant>(kind)) {
            const constant = is<ModuleConstant>(kind);
            const end = is<ModuleConstant>(kind) ? kind.value.of(definition).position : bindings.extent(id);
            if (constant && !this.bodyAnnotations(bindings, id, types,
                new WrittenRange(end, bindings.extent(id), null, null, null), reports)) return null;
            const annotation = is<Field>(kind) ? kind.annotation.of(definition)
                : is<ModuleConstant>(kind) && kind.annotation !== null ? kind.annotation.of(definition) : null;
            if (annotation === null) return null;
            if (!constant && parent !== null && this.annotations.loans.permits(syntax, conventionRoot(syntax, annotation))
                && (bindings.initializer(parent) === null || bindings.hasReferenceDecorator(parent))) {
                reports.report(Finding.plain(issueORIGIN01, syntax.span(annotation), syntax.span(bindings.nameNode(parent))));
                return null;
            }
            if (!this.resolveRange(bindings, types,
                new WrittenRange(annotation.position, end, self, null, null), reports)) return null;
            const type = this.annotations.get(annotation);
            if (type === null || !this.substitutions.requirements().value(types, type, storagePosition, reports, syntax.span(annotation))) return null;
            this.annotations.assign(definition, type);
            this.annotations.assign(bindings.nameNode(id), type);
            return type;
        }
        const receiver = is<Routine>(kind) && kind.parameters.receiver !== null
            ? kind.parameters.receiver.of(definition) : null;
        const body = bodyOf(syntax, definition);
        const end = body === null ? bindings.extent(id) : body.position;
        const inputs = inputRange(syntax, definition);
        let start = end;
        if (is<TypeAlias>(kind)) start = kind.target.of(definition).position;
        if (is<Routine>(kind)) {
            const result = kind.result.of(definition);
            this.annotations.loans.authorize(syntax, bindings, result, true);
            start = result.position;
        }
        if (inputs !== null && inputs.count !== 0) start = syntax.child(definition, inputs.first).position;
        if (receiver !== null) start = receiver.position;
        if (!this.resolveRange(bindings, types,
            new WrittenRange(start, end, self, null, null), reports)) return null;
        if (body !== null && !this.bodyAnnotations(bindings, id, types,
                new WrittenRange(end + 1, bindings.extent(id), self, null, null), reports)) return null;
        if (receiver !== null) {
            if (parent === null) throw new Error("Missing method owner");
            const actual = this.annotations.get(receiver);
            if (actual === null) return null;
            if (self === null || actual.position !== self.position) {
                reports.report(Finding.plain(issueSIG07, syntax.span(receiver), syntax.span(bindings.nameNode(parent))));
                return null;
            }
        }
        const result = is<TypeAlias>(kind) ? this.annotations.get(kind.target.of(definition))
            : callable(bindings, new CallableSite(definition, parent), types, this.annotations, reports);
        if (result !== null) this.annotations.assign(definition, result);
        return result;
    }
}
