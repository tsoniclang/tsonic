import { fit } from "../../types/formation/static.js";
import { Ranges } from "./ranges.js";
import { is, move, Error, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { Preparation, Requests, WrittenRange, type BodyAnnotation, argumentRole, localRole } from "./requests.js";
import { isStaticLiteral } from "../inputs/static.js";
import { beside, type DeclarationId } from "../../names/declarations/declaration.js";
import { CaseTest, Local, Uninitialized } from "../../syntax/nodes/statement.js";
import { ArrayType, TypeApplication, TypeSequence } from "../../syntax/nodes/type-syntax.js";
import { type Primitive, primitiveSelfType } from "../../syntax/tokens/leaves.js";
import { Arrow, Call } from "../../syntax/nodes/expression.js";
import { contractInterface, sequenceConstructorTarget, sequenceTypeArguments } from "../../syntax/tokens/declaration-roles.js";
import { ComputedFunction, Contract as Aggregate, TypeAlias, ModuleConstant, Parameter, Routine, Field } from "../../syntax/nodes/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { bodyOf } from "../../names/bindings/locals.js";
import { defaultOf, requiredCount } from "../../names/bindings/arguments.js";
import { headOf, typeNames, typeParameters, typeParameterCount, parameters as inputRange } from "../../names/bindings/inputs.js";
import { type ParameterList, type TypeId, type TypeRow, type TypeList } from "../../types/rows/type-rows.js";
import { type BinderValue, type ClassValue, typeSource } from "../../names/declarations/symbol.js";
import { atomicDomain, kindInterface, kindNominal, kindVariable } from "../../types/domains/domains.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { chargeHeaders, chargePublication } from "../../diagnostics/dimensions.js";
import { issueKIND01, issueORIGIN01, issueSIG07, issueSIG03 } from "../../diagnostics/codes.js";
import { externalClass, Identifier } from "../../syntax/nodes/production.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import { conventionRoot } from "../inputs/origins.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import { Application, Kinds } from "../inputs/kinds.js";
import { lentPosition, storagePosition, ValueRequirements } from "../../types/relations/requirements.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { ArrowInputs, ComputedHeader, compareComputed } from "./computed.js";
import { closeOrigins } from "../inputs/origin-paths.js";
import { Annotations, callable, CallableSite, parameterList } from "../inputs/type-syntax.js";

const withoutConstructor = "The class needs a constructor that gets what this field borrows.";
const sharedObject = "An object of a class with @reference can live longer than what it borrows. Store a value, or leave @reference out.";

class SignatureWork {
    requests: Requests;
    items: TypeList;
    kinds: Kinds;

    constructor() {
        this.requests = new Requests();
        this.items = new IdList<TypeRow>();
        this.kinds = new Kinds();
    }
}

// The type that a local or a new array has in the source.
function writtenType(syntax: Syntax, node: NodeId, self: TypeId | null): WrittenRange | null {
    const form = syntax.production(node);
    if (is<ArrayType>(form)) return WrittenRange.argument(syntax, node, self, false, true);
    const annotation = is<Uninitialized>(form) ? form.annotation.of(node)
        : is<Local>(form) && form.annotation !== null ? form.annotation.of(node)
        : is<CaseTest>(form) ? form.type.of(node) : null;
    return annotation === null ? null : new WrittenRange(annotation.position, syntax.subtreeEnd(annotation), self, null, localRole);
}

export class SignatureFormation {
    private sealed: boolean;
    // Instance formation needs the same value requirements and substitution cache after the requests are closed.
    substitutions: Substitutions;
    annotations: Annotations;
    private pending: SignatureWork | null;

    constructor(nodes: uint32) {
        this.sealed = false;
        this.substitutions = new Substitutions(new ValueRequirements());
        this.annotations = new Annotations(nodes);
        this.pending = new SignatureWork();
    }

    // Store all the fields before projecting the origins of a callable over this or another class.
    components(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>, type: TypeId, reports: mut<Reports>): boolean {
        const owner = types.nominalOwner(type);
        const width = bindings.fieldCount(owner);
        const syntax = bindings.syntax();
        const start = types.layouts.components.count();
        if (!reports.admitWork(chargePublication, width, syntax.span(bindings.definition(owner)))) return false;
        for (let slot: uint32 = 0; slot < width; slot += 1) {
            const field = bindings.fieldAt(owner, slot);
            const node = bindings.definition(field);
            const template = this.annotations.get(node);
            if (template === null) throw new Error("Missing declared field type");
            const actual = this.substitutions.member(types, type, template, reports, syntax.span(node));
            if (actual === null) {
                while (types.layouts.components.count() > start) types.layouts.components.pop();
                return false;
            }
            types.layouts.components.insert(type.position, field.position, actual.position);
        }
        return true;
    }

    finishComponents(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>, start: uint32, reports: mut<Reports>): boolean {
        for (let row = start; row < types.layouts.components.count(); row += 1) {
            const type = new Id<TypeRow>(types.layouts.components.leftAt(row));
            if (!types.layouts.contents.applied(types.nominalOwner(type))) continue;
            const node = bindings.syntax().definition(types.layouts.components.rightAt(row));
            const template = this.annotations.get(node);
            if (template === null) throw new Error("Missing declared field type");
            const actual = this.substitutions.member(types, type, template, reports, bindings.syntax().span(node));
            if (actual === null) return false;
            types.layouts.components.replaceAt(row, actual.position);
        }
        return true;
    }

    work(): borrow<SignatureWork> {
        if (this.pending === null) throw new Error("Missing annotation work");
        return this.pending;
    }

    editWork(this: mut<SignatureFormation>): mut<SignatureWork> {
        if (this.pending === null) throw new Error("Missing annotation work");
        return this.pending;
    }

    requireOpen(): void {
        if (this.sealed) throw new Error("Signature formation already closed");
    }

    // Texts can still add declarations after close. Only publication ends that work.
    publish(this: mut<SignatureFormation>): void {
        if (!this.sealed) throw new Error("Unfinished declaration types");
        if (this.work().requests.inputs.count() === 0) this.pending = null;
    }

    close(this: mut<SignatureFormation>): void {
        this.requireOpen();
        this.sealed = true;
    }

    hasWork(): boolean { return this.pending !== null; }
    mark(): uint32 { return this.work().requests.mark(); }

    rewind(this: mut<SignatureFormation>, mark: uint32, types: mut<Types>): void {
        if (this.pending === null) {
            if (mark !== 0) throw new Error("Missing annotation mark");
            return;
        }
        this.pending.requests.rewind(mark, this.annotations, types);
    }

    inputs(root: NodeId): uint32 {
        if (this.pending === null || this.annotations.get(root) !== null) return 0;
        const range = this.pending.requests.deferred(root);
        return range === null ? 0 : range.count;
    }

    input(root: NodeId, position: uint32): NodeId {
        const range = this.work().requests.deferred(root);
        if (range === null) throw new Error("Missing delayed annotation");
        return this.work().requests.input(range, position);
    }

    resolve(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>, root: NodeId, terms: TypeList,
        reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Missing delayed annotation");
        const range = this.pending.requests.deferred(root);
        if (range === null || range.count !== terms.count()) throw new Error("Wrong delayed input count");
        let fitted = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < range.count; i += 1) {
            const site = this.pending.requests.input(range, i);
            const input = bindings.staticInput(site);
            if (input === null) throw new Error("Missing static input");
            const domain = this.annotations.inputDomain(types, input);
            const value = fit(types, terms.at(i), domain, bindings.syntax().span(site), reports);
            if (value === null) return false;
            fitted.append(value);
        }
        this.pending.requests.open(range);
        for (let i: uint32 = 0; i < range.count; i += 1) {
            this.annotations.assign(this.pending.requests.input(range, i), fitted.at(i));
        }
        const before = reports.findingCount();
        return this.resume(bindings, types, range, reports) && before === reports.findingCount();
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

    declareKinds(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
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
        return this.editWork().kinds.declare(bindings, types, id, reports);
    }

    // Forms the default of one type parameter. `own` has the parameters before it, which are open there. False after a finding.
    defaultType(this: mut<SignatureFormation>, bindings: Bindings, binder: NodeId, own: TypeList, types: mut<Types>,
        reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const written = defaultOf(syntax, binder);
        const parameter = this.annotations.get(binder);
        if (written === null || parameter === null) throw new Error("Missing default");
        const owner = types.variable(parameter).declaration;
        const slot = own.count();
        // The domain already has its finding. Its default has no type to be read against.
        if (bindings.staticBound(binder) !== null && types.bounds.binderDomain(owner, slot) === null) return false;
        this.editWork().kinds.expectDefault(bindings, binder, new Application(owner, written, slot));
        if (!this.resolveRange(bindings, types,
            new WrittenRange(written.position, syntax.subtreeEnd(written), null, null, null), reports)) return false;
        const type = this.annotations.get(written);
        if (type === null) return false;
        let actuals = new IdList<TypeRow>();
        for (let index: uint32 = 0; index < slot; index += 1) actuals.append(own.at(index));
        actuals.append(type);
        if (this.substitutions.bind(types, owner, actuals, reports, syntax.span(written)) === null) return false;
        types.bounds.declareDefault(owner, slot, type);
        return true;
    }

    // The type of a name that leaves out all arguments. Null if a default has a finding.
    private withoutArguments(this: mut<SignatureFormation>, types: mut<Types>, owner: DeclarationId, template: TypeId, site: Span,
        reports: mut<Reports>): TypeId | null {
        let actuals = new IdList<TypeRow>();
        if (!this.substitutions.complete(types, owner, actuals, reports, site)) return null;
        const environment = this.substitutions.bind(types, owner, actuals, reports, site);
        return environment === null ? null : this.substitutions.project(types, environment, template, reports, site);
    }

    declareAggregate(this: mut<SignatureFormation>, bindings: Bindings, definition: NodeId, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): boolean {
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
        let items: mut<TypeList> = this.editWork().items;
        items.clear();
        const arity = typeParameterCount(syntax, definition);
        for (let slot: uint32 = 0; slot < arity; slot += 1) items.append(types.parameter(id, slot));
        const template = types.nominal(id, items, contract ? kindInterface : kindNominal);
        if (contract) this.annotations.declareInterface(id, template);
        else this.annotations.assign(definition, template);
        return true;
    }

    private resolveRange(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>,
        written: WrittenRange, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Missing annotation work");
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

    private formRange(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>,
        written: WrittenRange, reports: mut<Reports>): boolean {
        if (this.pending === null) throw new Error("Missing annotation work");
        let reader = new Ranges(this.annotations, this.substitutions, this.pending.kinds, this.pending.items);
        return reader.form(bindings, types, written, reports);
    }

    // The type that `boundType` gave. A name without arguments is a head and no type of its own, so it has the type of its alias.
    formedBound(bindings: Bindings, bound: NodeId): TypeId | null {
        const syntax = bindings.syntax();
        const alias = is<Identifier>(syntax.production(bound)) ? bindings.sourceType(bound) : null;
        if (alias === null) return this.annotations.get(bound);
        const site = typeSource(alias).site;
        return typeParameterCount(syntax, site) === 0 ? this.annotations.get(site) : this.annotations.get(bound);
    }

    // Forms the type of a bound that is written as a type. Null if it has a finding.
    boundType(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>, bound: NodeId, self: TypeId | null,
        reports: mut<Reports>): TypeId | null {
        const syntax = bindings.syntax();
        const alias = is<Identifier>(syntax.production(bound)) ? bindings.sourceType(bound) : null;
        if (alias !== null) {
            const site = typeSource(alias).site;
            const arity = typeParameterCount(syntax, site);
            const known = this.formedBound(bindings, bound);
            if (arity === 0 || known !== null) return known;
            if (requiredCount(syntax, site) === 0) {
                const template = this.annotations.get(site);
                const type = template === null ? null
                    : this.withoutArguments(types, typeSource(alias).owner, template, syntax.span(bound), reports);
                if (type !== null) this.annotations.assign(bound, type);
                return type;
            }
            const declared = syntax.span(bindings.nameNode(typeSource(alias).owner));
            reports.report(Finding.difference(issueSIG03, syntax.span(bound), declared, arity, 0));
            return null;
        }
        const written = new WrittenRange(bound.position, syntax.subtreeEnd(bound), self, null, null);
        return this.resolveRange(bindings, types, written, reports) ? this.formedBound(bindings, bound) : null;
    }

    constraintArguments(this: mut<SignatureFormation>, bindings: Bindings, types: mut<Types>,
        claim: NodeId, self: TypeId | null, reports: mut<Reports>): TypeList | null {
        const syntax = bindings.syntax();
        let argumentsList = new IdList<TypeRow>();
        const contract = bindings.sourceType(headOf(syntax, claim));
        if (contract === null) throw new Error("Missing source constraint");
        const owner = typeSource(contract).owner;
        if (!is<TypeApplication>(syntax.production(claim))) {
            return this.substitutions.complete(types, owner, argumentsList, reports, syntax.span(claim)) ? move(argumentsList) : null;
        }
        if (!this.editWork().kinds.expect(syntax, types, claim, owner, reports)) return null;
        const first = syntax.child(claim, 1);
        if (!this.resolveRange(bindings, types,
            new WrittenRange(first.position, syntax.subtreeEnd(claim), self, null, null), reports)) return null;
        for (let slot: uint32 = 1; slot < syntax.childCount(claim); slot += 1) {
            const actual = this.annotations.get(syntax.child(claim, slot));
            if (actual === null) return null;
            argumentsList.append(actual);
        }
        return this.substitutions.complete(types, owner, argumentsList, reports, syntax.span(claim)) ? move(argumentsList) : null;
    }

    // The types that an arrow writes for its inputs and its result.
    private arrowTypes(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId, types: mut<Types>,
        arrow: ArrowInputs, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const self = arrow.self;
        const role = arrow.role;
        for (let slot: uint32 = 0; slot < arrow.parameters.count; slot += 1) {
            const parameter = syntax.child(arrow.node, arrow.parameters.first + slot);
            const data = syntax.production(parameter);
            if (!is<Parameter>(data)) throw new Error("Expected arrow parameter");
            if (data.annotation !== null && !this.resolveRange(bindings, types,
                new WrittenRange(parameter.position, syntax.subtreeEnd(parameter), self, null, role), reports)) return false;
            const name = data.name.of(parameter);
            if (hasParts(syntax, name) && !this.bodyAnnotations(bindings, id, types,
                new WrittenRange(name.position, syntax.subtreeEnd(name), self, null, null), reports)) return false;
        }
        const result = arrow.result;
        if (result === null) return true;
        this.annotations.loans.authorize(bindings, result, true);
        return this.resolveRange(bindings, types, new WrittenRange(result.position, syntax.subtreeEnd(result), self, null, role), reports);
    }

    // The nodes of a text of `code`. Its names in `<…>` stand for these closed types.
    append(this: mut<SignatureFormation>, syntax: Syntax, definition: NodeId, closed: TypeList, types: mut<Types>,
        reports: mut<Reports>): boolean {
        this.annotations.extend(syntax.count());
        const list = typeNames(syntax, definition);
        const count: uint32 = list === null ? 0 : syntax.childCount(list);
        if (count !== closed.count()) throw new Error("Wrong count of closed types");
        for (let slot: uint32 = 0; slot < count && list !== null; slot += 1) {
            const binder = syntax.child(list, slot);
            this.annotations.assign(binder, closed.at(slot));
            this.annotations.assign(syntax.child(binder, 0), closed.at(slot));
            if (!closeOrigins(types, binder, closed.at(slot), reports, syntax.span(definition))) return false;
        }
        return true;
    }

    // The header of a text of `code`, whose signature is known, and the types that its body writes.
    computed(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId, expected: TypeId, types: mut<Types>,
        reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const data = syntax.production(definition);
        if (!is<ComputedFunction>(data)) throw new Error("Expected the arrow of a text");
        const inputs = new ArrowInputs(definition, data.parameters, data.annotation === null ? null : data.annotation.of(definition), null, null);
        if (!this.arrowTypes(bindings, id, types, inputs, reports)) return false;
        if (!compareComputed(bindings, new ComputedHeader(inputs, expected), types, this.annotations, reports)) return false;
        this.annotations.assign(definition, expected);
        const body = data.body.of(definition);
        return this.bodyAnnotations(bindings, id, types, new WrittenRange(body.position, bindings.extent(id), null, null, null), reports);
    }

    // The class that a type parameter stands for in a text of `code`.
    private classBehind(types: Types, binder: NodeId): DeclarationId | null {
        const type = this.annotations.get(binder);
        if (type === null || types.kind(type).same(kindVariable) || types.constructorArity(type) === 0) return null;
        return types.constructorInfo(type).declaration;
    }

    private bodyAnnotations(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, body: WrittenRange, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const start = body.root.position;
        const self = body.self;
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
                const inputs = new ArrowInputs(target, form.parameters, form.annotation === null ? null : form.annotation.of(target), self, argumentRole);
                if (!this.arrowTypes(bindings, id, types, inputs, reports)) return false;
                position = form.body.of(target).position - 1;
                continue;
            }
            const written = writtenType(syntax, target, self);
            if (written !== null) {
                if (!this.resolveRange(bindings, types, written, reports)) return false;
                position = written.end - 1;
                continue;
            }
            if (!is<TypeSequence>(form)) continue;
            if (!form.role.same(sequenceTypeArguments) && (!form.role.same(sequenceConstructorTarget)
                || syntax.childCount(target) < 2)) continue;
            if (form.role.same(sequenceConstructorTarget)) {
                const value = bindings.expressionValue(id, syntax.child(target, 0));
                const declared = is<ClassValue>(value) ? value.owner : is<BinderValue>(value) ? this.classBehind(types, value.site) : null;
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

    // The declared type of a field or of a module constant.
    private stored(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId, self: TypeId | null,
        types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        const parent = bindings.parent(id);
        const constant = is<ModuleConstant>(kind);
        const end = is<ModuleConstant>(kind) ? kind.value.of(definition).position : bindings.extent(id);
        if (constant && !this.bodyAnnotations(bindings, id, types,
            new WrittenRange(end, bindings.extent(id), null, null, null), reports)) return null;
        const name = bindings.nameNode(id);
        if (bindings.isPattern(id) && !this.bodyAnnotations(bindings, id, types,
            new WrittenRange(name.position, syntax.subtreeEnd(name), null, null, null), reports)) return null;
        const annotation = is<Field>(kind) ? kind.annotation.of(definition)
            : is<ModuleConstant>(kind) && kind.annotation !== null ? kind.annotation.of(definition) : null;
        if (annotation === null) return null;
        if (!constant && parent !== null && this.annotations.loans.permits(syntax, conventionRoot(syntax, annotation))
            && (bindings.hasReferenceDecorator(parent) || (bindings.initializer(parent) === null
                && !externalClass(syntax.production(bindings.definition(parent)))))) {
            const advice = bindings.initializer(parent) === null ? withoutConstructor : sharedObject;
            reports.report(Finding.hinted(issueORIGIN01, syntax.span(annotation), syntax.span(bindings.nameNode(parent)), advice));
            return null;
        }
        if (!this.resolveRange(bindings, types,
            new WrittenRange(annotation.position, end, self, null, null), reports)) return null;
        const type = this.annotations.get(annotation);
        const position = this.annotations.loans.access(annotation).value() ? storagePosition : lentPosition;
        if (type === null || !this.substitutions.requirements().value(types, type, position, reports, syntax.span(annotation))) return null;
        this.annotations.assign(definition, type);
        this.annotations.assign(name, type);
        return type;
    }

    // The class around a declaration that has an object of it.
    private self(bindings: Bindings, id: DeclarationId): TypeId | null {
        const kind = bindings.syntax().production(bindings.definition(id));
        const parent = bindings.parent(id);
        return parent === null || beside(kind) ? null : this.annotations.get(bindings.definition(parent));
    }

    // The type of a declaration that writes it.
    header(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const definition = bindings.definition(id);
        const kind = bindings.syntax().production(definition);
        const self = this.self(bindings, id);
        if (is<Field>(kind) || is<ModuleConstant>(kind)) return this.stored(bindings, id, self, types, reports);
        if (!this.written(bindings, id, types, reports)) return null;
        const result = is<TypeAlias>(kind) ? this.annotations.get(kind.target.of(definition))
            : callable(bindings, new CallableSite(definition, bindings.parent(id)), types, this.annotations, reports);
        if (result !== null) this.annotations.assign(definition, result);
        return result;
    }

    // The inputs of a function that does not write its result. Null after a finding.
    openInputs(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): ParameterList | null {
        return this.written(bindings, id, types, reports)
            ? parameterList(bindings, bindings.definition(id), this.annotations) : null;
    }

    // The types of the inputs and of the result. An input with a pattern has a range of its own, and its defaults are like a body.
    private inputRanges(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, whole: WrittenRange, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const self = whole.self;
        const definition = bindings.definition(id);
        const inputs = inputRange(syntax, definition);
        let last = whole.end;
        for (let slot: uint32 = inputs === null ? 0 : inputs.count; slot > 0 && inputs !== null; slot -= 1) {
            const input = syntax.child(definition, inputs.first + slot - 1);
            const pattern = syntax.child(input, 0);
            if (!hasParts(syntax, pattern)) continue;
            const behind = new WrittenRange(syntax.subtreeEnd(input), last, self, null, null);
            if (behind.root.position < last && !this.resolveRange(bindings, types, behind, reports)) return false;
            last = input.position;
            if (!this.resolveRange(bindings, types, new WrittenRange(last, syntax.subtreeEnd(input), self, null, null), reports)) return false;
            const defaults = new WrittenRange(pattern.position, syntax.subtreeEnd(pattern), self, null, null);
            if (!this.bodyAnnotations(bindings, id, types, defaults, reports)) return false;
        }
        return whole.root.position >= last || this.resolveRange(bindings, types,
            new WrittenRange(whole.root.position, last, self, null, null), reports);
    }

    // Forms every type that is written in a function or an alias. False after a finding.
    private written(this: mut<SignatureFormation>, bindings: Bindings, id: DeclarationId,
        types: mut<Types>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        const parent = bindings.parent(id);
        const self = this.self(bindings, id);
        const receiver = is<Routine>(kind) && kind.parameters.receiver !== null
            ? kind.parameters.receiver.of(definition) : null;
        const body = bodyOf(syntax, definition);
        const end = body === null ? bindings.extent(id) : body.position;
        const inputs = inputRange(syntax, definition);
        let start = end;
        if (is<TypeAlias>(kind)) start = kind.target.of(definition).position;
        if (is<Routine>(kind) && kind.result !== null) {
            const result = kind.result.of(definition);
            this.annotations.loans.authorize(bindings, result, true);
            start = result.position;
        }
        if (inputs !== null && inputs.count !== 0) start = syntax.child(definition, inputs.first).position;
        if (receiver !== null) start = receiver.position;
        if (body === null) this.annotations.authorizeGuard(syntax, definition);
        const whole = new WrittenRange(start, end, self, null, null);
        if (!this.inputRanges(bindings, id, types, whole, reports)) return false;
        if (body !== null && !this.bodyAnnotations(bindings, id, types,
                new WrittenRange(end + 1, bindings.extent(id), self, null, null), reports)) return false;
        if (receiver === null) return true;
        if (parent === null) throw new Error("Missing method owner");
        const actual = this.annotations.get(receiver);
        if (actual === null) return false;
        if (self !== null && actual.position === self.position) return true;
        reports.report(Finding.plain(issueSIG07, syntax.span(receiver), syntax.span(bindings.nameNode(parent))));
        return false;
    }
}
