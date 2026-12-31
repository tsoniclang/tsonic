import type { Span } from "../../source/span.js";
import { fit, FitSite } from "../../types/formation/static.js";
import { Ranges, reserveAlias } from "./ranges.js";
import { ConstructorHead } from "./named-types.js";
import { is, move, Error, type borrow, type origins, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Requests, WrittenRange, type BodyAnnotation } from "./requests.js";
import { isStaticLiteral } from "../inputs/static.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { beside, type Declaration, type DeclarationId } from "../../names/declarations/declaration.js";
import { Entry, TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { type Primitive, primitiveSelfType } from "../../syntax/tokens/leaves.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import {
    ComputedFunction,
    Contract as Aggregate,
    TypeAlias,
    ModuleConstant,
    Routine,
    Field,
} from "../../syntax/nodes/declaration.js";
import { boundAt, boundCount, defaultOf, nextBinder } from "../../names/bindings/arguments.js";
import { conjunct, headOf, typeNames, typeParameters, typeParameterCount } from "../../names/bindings/inputs.js";
import {
    Equal,
    Claim,
    Variable,
    Together,
    type TypeId,
    type TypeRow,
    type TypeList,
} from "../../types/rows/type-rows.js";
import { DeclaredType, typeSource } from "../../names/declarations/symbol.js";
import { scalarChoices } from "../../types/formation/scalar-choices.js";
import { assumes } from "../../types/relations/relations.js";
import { plainStorage } from "../../names/declarations/standard.js";
import { createList, rowAt, rowCount } from "../../platform/list.js";
import {
    Assumption,
    Scope,
    type ScopeId,
    subjectOf,
    ConditionInput,
    ConstructorInput,
    ValueInput,
    StaticInput,
} from "../../types/formation/bounds.js";
import { staticKind, kindInterface, kindNominal } from "../../types/domains/domains.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { chargeHeaders, chargePublication } from "../../diagnostics/dimensions.js";
import { issueKIND01, issueORIGIN01 } from "../../diagnostics/codes.js";
import { externalClass } from "../../syntax/nodes/production.js";
import { conventionRoot } from "../inputs/origins.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import { Application, binaryResult, declareBound, Kinds, omissions } from "../inputs/kinds.js";
import { lentPosition, storagePosition, ValueRequirements } from "../../types/relations/requirements.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { ArrowInputs, ComputedHeader, compareComputed } from "./computed.js";
import { closeOrigins } from "../inputs/origin-paths.js";
import { Annotations, callable, CallableSite, staticRequirement } from "../inputs/type-syntax.js";

const withoutConstructor = "The class needs a constructor that gets what this field borrows.";
const sharedObject =
    "An object of a class with @reference can live longer than what it borrows. Store a value, or leave @reference out.";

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

// Declarations add only unconditional reverse equalities to a child. Trials
// keep all projected premises local and never change the caller's obligations or layout.
export class Premises {
    private plan: Scope;
    private trial: boolean;
    private local: ScopeId | null;

    constructor(scope: Scope, trial: boolean) {
        this.plan = scope;
        this.trial = trial;
        this.local = null;
    }

    private child(this: mut<Premises>, types: mut<Types>): ScopeId {
        const local = this.local;
        if (local !== null) {
            return local;
        }
        const next = types.bounds.enter(this.plan);
        this.local = next;
        return next;
    }

    add(
        this: mut<Premises>,
        types: mut<Types>,
        formal: TypeId,
        fact: Assumption,
        syntax: Syntax,
        reports: mut<Reports>,
    ): boolean {
        const id = this.plan.owner;
        if (this.trial) {
            const local = this.child(types);
            types.bounds.assume(subjectOf(local, formal), fact);
        }
        let pending = new IdList<TypeRow>();
        pending.append(fact.predicate);
        while (pending.count() !== 0) {
            if (!reports.admitWork(chargeHeaders, 1, syntax.span(fact.site))) {
                return false;
            }
            const shape = types.at(pending.pop()).shape;
            if (is<Together>(shape)) {
                for (let k: uint32 = 0; k < shape.terms.count; k += 1) {
                    pending.append(types.argument(shape.terms, k));
                }
            } else if (is<Claim>(shape) && !this.trial) {
                const contract: TypeId = shape.contract;
                const owner = types.nominalOwner(contract);
                for (let k: uint32 = 0; k < types.argumentCount(contract); k += 1) {
                    if (types.layouts.loanless(owner, k)) {
                        const argument = types.at(types.argument(contract, k)).shape;
                        if (is<Variable>(argument) && argument.declaration.same(id)) {
                            types.layouts.declareLoanless(id, argument.position);
                        }
                    }
                }
            } else if (is<Equal>(shape) && !shape.expected.same(formal)) {
                const other: TypeId = shape.expected;
                const local = this.child(types);
                const reverse = types.predicate(new Equal(formal));
                types.bounds.assume(subjectOf(local, other), new Assumption(reverse, fact.site));
            }
        }
        return true;
    }

    finish(this: mut<Premises>, types: mut<Types>): ScopeId | null {
        const local = this.local;
        if (local !== null) {
            types.bounds.seal(local);
        }
        return local;
    }
}

export class SignatureFormation {
    private sealed: boolean;
    private readOperators: PairIndex;
    private scopes: PairIndex;
    // Instance formation needs the same value requirements and substitution cache after the requests are closed.
    substitutions: Substitutions;
    annotations: Annotations;
    private pending: SignatureWork | null;

    constructor(nodes: uint32) {
        this.sealed = false;
        this.readOperators = new PairIndex();
        this.scopes = new PairIndex();
        this.substitutions = new Substitutions(new ValueRequirements());
        this.annotations = new Annotations(nodes);
        this.pending = new SignatureWork();
    }

    takeSubstitutions(this: owned<SignatureFormation>): Substitutions {
        const empty = new Substitutions(null);
        const checked = move(this.substitutions);
        this.substitutions = move(empty);
        return move(checked);
    }

    // Store all the fields before projecting the origins of a callable over this or another class.
    components(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        type: TypeId,
        reports: mut<Reports>,
    ): boolean {
        const owner = types.nominalOwner(type);
        const width = bindings.fieldCount(owner);
        const syntax = bindings.syntax();
        const start = types.layouts.components.count();
        if (!reports.admitWork(chargePublication, width, syntax.span(bindings.definition(owner)))) {
            return false;
        }
        for (let slot: uint32 = 0; slot < width; slot += 1) {
            const field = bindings.fieldAt(owner, slot);
            const node = bindings.definition(field);
            const template = this.annotations.get(node);
            if (template === null) {
                throw new Error("Missing declared field type");
            }
            const actual = this.substitutions.member(types, type, template, reports, syntax.span(node));
            if (actual === null) {
                while (types.layouts.components.count() > start) {
                    types.layouts.components.pop();
                }
                return false;
            }
            types.layouts.components.insert(type.position, field.position, actual.position);
        }
        return true;
    }

    finishComponents(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        start: uint32,
        reports: mut<Reports>,
    ): boolean {
        for (let row = start; row < types.layouts.components.count(); row += 1) {
            const type = new Id<TypeRow>(types.layouts.components.leftAt(row));
            if (!types.layouts.contents.applied(types.nominalOwner(type))) {
                continue;
            }
            const node = bindings.syntax().definition(types.layouts.components.rightAt(row));
            const template = this.annotations.get(node);
            if (template === null) {
                throw new Error("Missing declared field type");
            }
            const actual = this.substitutions.member(types, type, template, reports, bindings.syntax().span(node));
            if (actual === null) {
                return false;
            }
            types.layouts.components.replaceAt(row, actual.position);
        }
        return true;
    }

    work(): borrow<SignatureWork> {
        if (this.pending === null) {
            throw new Error("Missing annotation work");
        }
        return this.pending;
    }

    editWork(this: mut<SignatureFormation>): mut<SignatureWork> {
        if (this.pending === null) {
            throw new Error("Missing annotation work");
        }
        return this.pending;
    }

    requireOpen(): void {
        if (this.sealed) {
            throw new Error("Signature formation already closed");
        }
    }

    // Texts can still add declarations after close. Only publication ends that work.
    publish(this: mut<SignatureFormation>): void {
        if (!this.sealed) {
            throw new Error("Unfinished declaration types");
        }
        if (this.work().requests.inputs.count() === 0) {
            this.pending = null;
        }
    }

    close(this: mut<SignatureFormation>): void {
        this.requireOpen();
        this.sealed = true;
    }

    pair(this: mut<SignatureFormation>, write: DeclarationId, read: DeclarationId): void {
        this.readOperators.insert(write.position, 0, read.position);
    }

    readOperator(write: DeclarationId): DeclarationId | null {
        const paired = this.readOperators.lookup(write.position, 0);
        return paired === null ? null : new Id<Declaration>(paired);
    }

    hasWork(): boolean {
        return this.pending !== null;
    }
    mark(): uint32 {
        return this.work().requests.mark();
    }

    rewind(this: mut<SignatureFormation>, mark: uint32, types: mut<Types>): void {
        if (this.pending === null) {
            if (mark !== 0) {
                throw new Error("Missing annotation mark");
            }
            return;
        }
        this.pending.requests.rewind(mark, this.annotations, types);
    }

    callInputs(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        site: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        for (let i: uint32 = 1; i < syntax.childCount(site); i += 1) {
            const argument = syntax.child(site, i);
            if (this.annotations.get(argument) !== null || this.inputs(argument) !== 0) {
                continue;
            }
            const range = WrittenRange.argument(syntax, argument, null, false, false);
            let reader = this.reader();
            if (!reader.resolveRange(bindings, types, range, reports)) {
                return false;
            }
        }
        return true;
    }

    inputs(root: NodeId): uint32 {
        const range = this.pending === null ? null : this.pending.requests.deferred(root);
        return range === null || this.annotations.get(root) !== null ? 0 : range.count;
    }

    input(root: NodeId, position: uint32): NodeId {
        const range = this.work().requests.deferred(root);
        if (range === null) {
            throw new Error("Missing delayed annotation");
        }
        return this.work().requests.input(range, position);
    }

    resolve(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        root: NodeId,
        terms: TypeList,
        reports: mut<Reports>,
    ): boolean {
        if (this.pending === null) {
            throw new Error("Missing delayed annotation");
        }
        const range = this.pending.requests.deferred(root);
        if (range === null || range.count !== terms.count()) {
            throw new Error("Wrong delayed input count");
        }
        let fitted = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < range.count; i += 1) {
            const site = this.pending.requests.input(range, i);
            const input = bindings.staticInput(site);
            if (input === null) {
                throw new Error("Missing static input");
            }
            const domain = this.annotations.inputDomain(types, input);
            const at = bindings.syntax().span(site);
            const source: Span | FitSite =
                input.binder === null ? at : new FitSite(at, bindings.syntax().span(input.binder));
            const value = fit(types, terms.at(i), domain, source, reports);
            if (value === null) {
                return false;
            }
            fitted.append(value);
        }
        this.pending.requests.open(range);
        for (let i: uint32 = 0; i < range.count; i += 1) {
            this.annotations.assign(this.pending.requests.input(range, i), fitted.at(i));
        }
        const before = reports.findingCount();
        return this.resume(bindings, types, range, reports) && before === reports.findingCount();
    }

    constructorType(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        owner: DeclarationId,
        types: mut<Types>,
        written: NodeId,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = bindings.syntax();
        const target = new DeclaredType(owner, bindings.definition(owner));
        const template = this.annotations.get(target.site);
        if (template === null || typeParameterCount(syntax, target.site) === 0) {
            return null;
        }
        const head = new ConstructorHead(syntax, target, template);
        return head.abstract(types, this.substitutions, null, reports, syntax.span(written));
    }

    binders(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        reserveAlias(bindings, id, types, this.annotations);
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) {
            return true;
        }
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const binder = syntax.child(list, slot);
            const parameter = types.parameter(id, slot);
            this.annotations.assign(binder, parameter);
            this.annotations.assign(syntax.child(binder, 0), parameter);
        }
        let hidden = syntax.childCount(list);
        let next = list.position;
        while (next < syntax.subtreeEnd(list)) {
            const entry = nextBinder(syntax, list, next);
            if (entry === null) {
                break;
            }
            next = entry.position + 1;
            const data = syntax.production(entry);
            if (is<Entry>(data)) {
                const parameter = types.parameter(id, hidden);
                hidden += 1;
                this.annotations.assign(entry, parameter);
                if (data.label !== null) {
                    this.annotations.assign(data.label.of(entry), parameter);
                }
            }
        }
        if (this.pending === null) {
            throw new Error("Missing annotation work");
        }
        return this.pending.kinds.declare(bindings, types, id, this.annotations, reports);
    }

    declareKinds(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) {
            return true;
        }
        let next = list.position;
        while (next < syntax.subtreeEnd(list)) {
            const binder = nextBinder(syntax, list, next);
            if (binder === null) {
                break;
            }
            next = binder.position + 1;
            const bound = bindings.staticBound(binder);
            if (bound === null) {
                continue;
            }
            const argument = syntax.childCount(bound) === 2 ? syntax.child(bound, 1) : null;
            if (argument !== null && !isStaticLiteral(syntax, argument)) {
                let reader = this.reader();
                if (
                    !reader.resolveRange(
                        bindings,
                        types,
                        new WrittenRange(argument.position, syntax.subtreeEnd(bound), null, null, null),
                        reports,
                    )
                ) {
                    return false;
                }
                const domain = this.annotations.get(argument);
                if (domain !== null) {
                    const kind = types.kind(domain);
                    const formal = this.annotations.get(binder);
                    if (formal !== null && staticKind(kind)) {
                        const slot = types.variable(formal).position;
                        types.bounds.declareDomain(id, slot, new StaticInput(domain));
                        continue;
                    }
                }
            }
            if (!reports.report(Finding.plain(issueKIND01, syntax.span(bound), null))) {
                return false;
            }
        }
        this.editWork().kinds.finish(types, id, syntax.childCount(list));
        return true;
    }

    // Forms the default of one type parameter. `own` has the parameters before it, which are open there. False after a finding.
    defaultType(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        binder: NodeId,
        own: TypeList,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const written = defaultOf(syntax, binder);
        const parameter = this.annotations.get(binder);
        if (written === null || parameter === null) {
            throw new Error("Missing default");
        }
        const owner = types.variable(parameter).declaration;
        const slot = own.count();
        // The domain already has its finding. Its default has no type to be read against.
        if (bindings.staticBound(binder) !== null && types.staticDomain(parameter) === null) {
            return false;
        }
        const definition = bindings.definition(owner);
        const declaration = syntax.production(definition);
        const self =
            is<Aggregate>(declaration) && declaration.role.same(contractInterface)
                ? this.annotations.get(definition)
                : this.self(bindings, owner);
        this.editWork().kinds.expectDefault(bindings, types, binder, new Application(owner, written, slot));
        let reader = this.reader();
        if (
            !reader.resolveRange(
                bindings,
                types,
                new WrittenRange(written.position, syntax.subtreeEnd(written), self, null, null),
                reports,
            )
        ) {
            return false;
        }
        const type = this.annotations.get(written);
        if (type === null) {
            return false;
        }
        let actuals = new IdList<TypeRow>();
        for (let index: uint32 = 0; index < slot; index += 1) {
            actuals.append(own.at(index));
        }
        actuals.append(type);
        if (this.substitutions.bind(types, owner, actuals, reports, syntax.span(written)) === null) {
            return false;
        }
        types.bounds.declareDefault(owner, slot, type);
        return true;
    }

    declareAggregate(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        definition: NodeId,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const aggregate = syntax.production(definition);
        if (!is<Aggregate>(aggregate)) {
            throw new Error("Expected aggregate header");
        }
        const contract = aggregate.role.same(contractInterface);
        if (contract) {
            this.annotations.assign(definition, types.declareSelf(id));
            const end = syntax.subtreeEnd(definition);
            if (!reports.admitWork(chargeHeaders, end - definition.position, syntax.span(definition))) {
                return false;
            }
            for (
                let index = id.position + 1;
                index < bindings.count() && syntax.belongsTo(index, id.position);
                index += 1
            ) {
                const method = syntax.definition(index);
                if (staticRequirement(bindings, method)) {
                    this.annotations.declareStatic(id);
                    return true;
                }
                if (typeParameterCount(syntax, method) !== 0) {
                    return true;
                }
                const data = syntax.production(method);
                if (!is<Routine>(data)) {
                    throw new Error("Expected interface method");
                }
                const receiver = data.parameters.receiver === null ? null : data.parameters.receiver.of(method);
                const start = receiver === null ? method.position : syntax.subtreeEnd(receiver);
                const limit = syntax.subtreeEnd(method);
                for (let position = start; position < limit; position += 1) {
                    const node = new Id<Node>(position);
                    const atom = syntax.production(node);
                    if (is<Primitive>(atom) && atom.same(primitiveSelfType) && !bindings.originTerm(node)) {
                        return true;
                    }
                }
            }
        }
        let items: mut<TypeList> = this.editWork().items;
        items.clear();
        const arity = typeParameterCount(syntax, definition);
        for (let slot: uint32 = 0; slot < arity; slot += 1) {
            items.append(types.parameter(id, slot));
        }
        const template = types.nominal(id, items, contract ? kindInterface : kindNominal);
        if (contract) {
            this.annotations.declareInterface(id, template);
        } else {
            this.annotations.assign(definition, template);
        }
        return true;
    }

    resume(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        range: BodyAnnotation,
        reports: mut<Reports>,
    ): boolean {
        let reader = this.reader();
        return reader.form(bindings, types, range.written, reports);
    }

    private reader(this: mut<SignatureFormation>): origins<Ranges, this> {
        if (this.pending === null) {
            throw new Error("Missing annotation work");
        }
        return new Ranges(
            this.annotations,
            this.substitutions,
            this.pending.kinds,
            this.pending.items,
            this.pending.requests,
        );
    }

    // Read a condition in its own role. Keep equality on ordinary type parameters even when
    // substituted by an interface value. Keep type arguments in their declared roles.
    condition(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        bound: NodeId,
        self: TypeId | null,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = bindings.syntax();
        this.editWork().kinds.expectCondition(syntax, bound);
        const written = new WrittenRange(bound.position, syntax.subtreeEnd(bound), self, null, null);
        let reader = this.reader();
        if (!reader.resolveRange(bindings, types, written, reports)) {
            return null;
        }
        const term = this.annotations.get(bound);
        if (term === null && !reports.stopped() && reports.findingCount() === 0) {
            reports.report(Finding.plain(issueKIND01, syntax.span(bound), null));
        }
        return term;
    }

    // Form each written requirement on its unique formal once, retaining its site.
    // Constructor entries have separate formals. A result promise belongs to its input domain.
    declareConditions(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) {
            return true;
        }
        const self = this.self(bindings, id);
        let next = list.position;
        while (next < syntax.subtreeEnd(list)) {
            const binder = nextBinder(syntax, list, next);
            if (binder === null) {
                break;
            }
            next = binder.position + 1;
            const formal = this.annotations.get(binder);
            if (formal === null) {
                throw new Error("Missing formal parameter");
            }
            const slot = types.variable(formal).position;
            const domain = types.bounds.domain(id, slot);
            for (let i: uint32 = 0; i < boundCount(syntax, binder); i += 1) {
                const bound = boundAt(syntax, binder, i);
                const end = syntax.subtreeEnd(bound);
                for (let pos = bound.position; pos < end; ) {
                    const atom = conjunct(syntax, pos);
                    pos = syntax.subtreeEnd(atom);
                    const role = bindings.coreType(headOf(syntax, atom));
                    if (role === null || !role.isWhere()) {
                        continue;
                    }
                    for (let j: uint32 = 2; j < syntax.childCount(atom); j += 1) {
                        const input = syntax.child(atom, j);
                        if (!bindings.pointed(input) || !bindings.isAst(bindings.value(input))) {
                            continue;
                        }
                        const range = new WrittenRange(input.position, syntax.subtreeEnd(input), self, null, null);
                        let reader = this.reader();
                        if (!reader.resolveRange(bindings, types, range, reports)) {
                            return false;
                        }
                    }
                }
            }
            if (is<ConstructorInput>(domain)) {
                const bound = boundAt(syntax, binder, 0);
                if (!is<ConditionInput>(domain.result) && syntax.childCount(bound) === 3) {
                    const promise = this.condition(bindings, types, syntax.child(bound, 2), self, reports);
                    if (promise === null) {
                        return false;
                    }
                    types.bounds.declarePromise(id, slot, promise);
                }
            } else if (is<ValueInput>(domain) && !this.editWork().kinds.declaresKind(binder)) {
                const count = boundCount(syntax, binder);
                if (count === 0) {
                    continue;
                }
                let obligations = createList<Assumption>();
                for (let i: uint32 = 0; i < count; i += 1) {
                    const root = boundAt(syntax, binder, i);
                    const end = syntax.subtreeEnd(root);
                    for (let nextAtom = root.position; nextAtom < end; ) {
                        const site = conjunct(syntax, nextAtom);
                        nextAtom = syntax.subtreeEnd(site);
                        const role = bindings.coreType(headOf(syntax, site));
                        if (bindings.hole(site) || (role !== null && role.isWhere())) {
                            continue;
                        }
                        const term = this.condition(bindings, types, site, self, reports);
                        const predicate =
                            term === null
                                ? null
                                : this.substitutions.relative(types, formal, term, syntax.span(site), reports);
                        if (predicate === null) {
                            return false;
                        }
                        const fact = new Assumption(predicate, site);
                        if (!declareBound(syntax, types, obligations, fact, reports)) {
                            return false;
                        }
                    }
                }
                if (rowCount(obligations) === 0) {
                    continue;
                }
                types.bounds.publish(formal, move(obligations));
                if (scalarChoices(types, formal) !== null || assumes(types, formal, plainStorage)) {
                    types.layouts.declareLoanless(id, slot);
                }
            }
        }
        return !reports.stopped();
    }

    arm(this: mut<SignatureFormation>, site: NodeId, scope: ScopeId): void {
        this.scopes.insert(site.position, 1, scope.position);
    }

    scopeAt(bindings: Bindings, site: NodeId): ScopeId | null {
        if (this.scopes.count() === 0) {
            return null;
        }
        const local = this.scopes.lookup(site.position, 1);
        return local === null ? this.scope(bindings, bindings.ownerOf(site)) : new Id<Scope>(local);
    }

    scope(bindings: Bindings, owner: DeclarationId | null): ScopeId | null {
        if (this.scopes.count() === 0) {
            return null;
        }
        let at = owner;
        while (at !== null) {
            const index = this.scopes.lookup(at.position, 0);
            if (index !== null) {
                return new Id<Scope>(index);
            }
            at = bindings.parent(at);
        }
        return null;
    }

    // Seal the root with unconditional reverse facts. Entry premises stay local
    // and reverse facts add no caller obligations.
    sealConditions(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        types.bounds.seal(null);
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            binaryResult(bindings, bindings.declarationAt(i), types);
        }
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            if (!this.sealDeclaration(bindings, bindings.declarationAt(i), types, reports)) {
                return false;
            }
        }
        return true;
    }

    sealDeclaration(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) {
            return true;
        }
        const parent = this.scope(bindings, bindings.parent(id));
        let facts = new Premises(new Scope(id, parent), false);
        for (let i: uint32 = 0; i < syntax.childCount(list); i += 1) {
            const formal = this.annotations.get(syntax.child(list, i));
            if (formal === null) {
                continue;
            }
            const count = rowCount(types.bounds.conditions(formal));
            for (let j: uint32 = 0; j < count; j += 1) {
                const fact: Assumption = rowAt(types.bounds.conditions(formal), j);
                if (!facts.add(types, formal, fact, syntax, reports)) {
                    return false;
                }
            }
        }
        const local = facts.finish(types);
        if (local !== null) {
            this.scopes.insert(id.position, 0, local.position);
        }
        return true;
    }

    constraintArguments(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        claim: NodeId,
        self: TypeId | null,
        reports: mut<Reports>,
    ): TypeList | null {
        const syntax = bindings.syntax();
        let argumentsList = new IdList<TypeRow>();
        const contract = bindings.sourceType(headOf(syntax, claim));
        const owner = contract === null ? null : typeSource(contract).owner;
        if (is<TypeApplication>(syntax.production(claim))) {
            if (owner !== null && !this.editWork().kinds.expect(syntax, types, claim, owner, reports)) {
                return null;
            }
            const first = syntax.child(claim, 1);
            const written = new WrittenRange(first.position, syntax.subtreeEnd(claim), self, null, null);
            let reader = this.reader();
            if (!reader.resolveRange(bindings, types, written, reports)) {
                return null;
            }
            for (let slot: uint32 = 1; slot < syntax.childCount(claim); slot += 1) {
                const actual = this.annotations.get(syntax.child(claim, slot));
                if (actual === null) {
                    return null;
                }
                argumentsList.append(actual);
            }
        }
        return owner === null ||
            this.substitutions.complete(types, omissions(syntax, owner), argumentsList, reports, syntax.span(claim))
            ? move(argumentsList)
            : null;
    }

    // The nodes of a text of `code`. Its names in `<…>` stand for these closed types.
    append(
        this: mut<SignatureFormation>,
        syntax: Syntax,
        definition: NodeId,
        closed: TypeList,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        this.annotations.extend(syntax.count());
        const list = typeNames(syntax, definition);
        const count: uint32 = list === null ? 0 : syntax.childCount(list);
        if (count !== closed.count()) {
            throw new Error("Wrong count of closed types");
        }
        for (let slot: uint32 = 0; slot < count && list !== null; slot += 1) {
            const binder = syntax.child(list, slot);
            this.annotations.assign(binder, closed.at(slot));
            this.annotations.assign(syntax.child(binder, 0), closed.at(slot));
            if (!closeOrigins(types, binder, closed.at(slot), reports, syntax.span(definition))) {
                return false;
            }
        }
        return true;
    }

    // The header of a text of `code`, whose signature is known, and the types that its body writes.
    computed(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        expected: TypeId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const data = syntax.production(definition);
        if (!is<ComputedFunction>(data)) {
            throw new Error("Expected the arrow of a text");
        }
        const inputs = new ArrowInputs(
            definition,
            data.parameters,
            data.annotation === null ? null : data.annotation.of(definition),
            null,
            null,
        );
        let reader = this.reader();
        if (!reader.arrowTypes(bindings, id, types, inputs, reports)) {
            return false;
        }
        if (!compareComputed(bindings, new ComputedHeader(inputs, expected), types, this.annotations, reports)) {
            return false;
        }
        this.annotations.assign(definition, expected);
        const body = data.body.of(definition);
        let bodyReader = this.reader();
        return bodyReader.bodyAnnotations(
            bindings,
            id,
            types,
            new WrittenRange(body.position, bindings.extent(id), null, null, null),
            reports,
        );
    }

    // The declared type of a field or of a module constant.
    private stored(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        self: TypeId | null,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        const parent = bindings.parent(id);
        const constant = is<ModuleConstant>(kind);
        const end = is<ModuleConstant>(kind) ? kind.value.of(definition).position : bindings.extent(id);
        let bodyReader = this.reader();
        if (
            constant &&
            !bodyReader.bodyAnnotations(
                bindings,
                id,
                types,
                new WrittenRange(end, bindings.extent(id), null, null, null),
                reports,
            )
        ) {
            return null;
        }
        const name = bindings.nameNode(id);
        let patternReader = this.reader();
        if (
            bindings.isPattern(id) &&
            !patternReader.bodyAnnotations(
                bindings,
                id,
                types,
                new WrittenRange(name.position, syntax.subtreeEnd(name), null, null, null),
                reports,
            )
        ) {
            return null;
        }
        const annotation = is<Field>(kind)
            ? kind.annotation.of(definition)
            : is<ModuleConstant>(kind) && kind.annotation !== null
              ? kind.annotation.of(definition)
              : null;
        if (annotation === null) {
            return null;
        }
        if (
            !constant &&
            parent !== null &&
            this.annotations.loans.permits(syntax, conventionRoot(syntax, annotation)) &&
            (bindings.hasReferenceDecorator(parent) ||
                (bindings.initializer(parent) === null &&
                    !externalClass(syntax.production(bindings.definition(parent)))))
        ) {
            const advice = bindings.initializer(parent) === null ? withoutConstructor : sharedObject;
            reports.report(
                Finding.hinted(issueORIGIN01, syntax.span(annotation), syntax.span(bindings.nameNode(parent)), advice),
            );
            return null;
        }
        if (constant && parent === null && bindings.quotedConstant(definition)) {
            this.annotations.authorize(bindings, definition);
        }
        let reader = this.reader();
        if (
            !reader.resolveRange(bindings, types, new WrittenRange(annotation.position, end, self, null, null), reports)
        ) {
            return null;
        }
        const type = this.annotations.get(annotation);
        const position = this.annotations.loans.access(annotation).value() ? storagePosition : lentPosition;
        if (
            type === null ||
            !this.substitutions.requirements().value(types, type, position, reports, syntax.span(annotation))
        ) {
            return null;
        }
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
    header(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        const definition = bindings.definition(id);
        const kind = bindings.syntax().production(definition);
        const self = this.self(bindings, id);
        if (is<Field>(kind) || is<ModuleConstant>(kind)) {
            return this.stored(bindings, id, self, types, reports);
        }
        if (is<TypeAlias>(kind) && !this.written(bindings, id, types, reports)) {
            return null;
        }
        const result = is<TypeAlias>(kind)
            ? this.annotations.get(kind.target.of(definition))
            : callable(bindings, new CallableSite(definition, bindings.parent(id)), types, this.annotations, reports);
        if (result !== null && this.annotations.get(definition) === null) {
            this.annotations.assign(definition, result);
        }
        return result;
    }

    written(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        let reader = this.reader();
        return reader.written(bindings, id, types, reports);
    }
}
