import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { projectedBinding } from "./origin-projection.js";
import { chargeSubstitution } from "../diagnostics/dimensions.js";
import { issueSIG01, issueSIG02, issueSIG05, issueSIG10 } from "../diagnostics/codes.js";
import { kindApplication, kindAtomic, kindCallable, kindError, kindFin, kindFixedArray, kindGuard, kindInterface,
    kindMutex, kindNominal, kindSelf, kindSequence, kindShared, kindTask, kindUnion, kindVariable, kindVoid, kindWeak,
    kindWildcard } from "../model/type-kinds.js";
import { type DeclarationId } from "../names/declaration.js";
import { sameTypeId, type TypeId, type TypeDomain } from "../base/ids.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { ParameterList, type TypeList, type Environment } from "./type-rows.js";
import type { Types } from "./formation.js";

class ValuePosition implements ImplicitlyCopyable {
    private readonly role: uint32;

    constructor(role: uint32) {
        if (role > 2) throw new Error("Invalid value position");
        this.role = role;
    }

    missing(site: Span): Finding {
        if (this.role === 0) return Finding.plain(issueSIG01, site, null);
        if (this.role === 1) return Finding.plain(issueSIG02, site, null);
        return Finding.plain(issueSIG05, site, null);
    }
}

export type { ValuePosition };

export const inputPosition = new ValuePosition(0);
export const armPosition = new ValuePosition(1);
export const storagePosition = new ValuePosition(2);

export class SubstitutionMark implements ImplicitlyCopyable {
    readonly images: uint32;
    readonly required: uint32;
    readonly pending: uint32;
    readonly ready: uint32;

    constructor(images: uint32, required: uint32, pending: uint32, ready: uint32) {
        this.images = images;
        this.required = required;
        this.pending = pending;
        this.ready = ready;
    }
}

export class ValueRequirements {
    private required: PairIndex;
    private reasons: List<ValuePosition>;
    private dependencies: PairIndex;
    private waiting: List<List<Forward>>;
    private ready: TypeList;
    private pending: List<Forward>;

    constructor() {
        this.required = new PairIndex();
        this.reasons = createList<ValuePosition>();
        this.dependencies = new PairIndex();
        this.waiting = createList<List<Forward>>();
        this.ready = new IdList<TypeDomain>();
        this.pending = createList<Forward>();
    }

    get(owner: DeclarationId, slot: uint32): ValuePosition | null {
        const row = this.required.lookup(owner.position, slot);
        return row === null ? null : rowAt(this.reasons, row);
    }

    private require(this: mut<ValueRequirements>, owner: DeclarationId, slot: uint32, reason: ValuePosition): boolean {
        if (this.required.insert(owner.position, slot, rowCount(this.reasons)) !== null) return false;
        appendRow(this.reasons, reason);
        return true;
    }

    value(this: mut<ValueRequirements>, types: Types, type: TypeId, reason: ValuePosition,
        reports: mut<Reports>, site: Span): boolean {
        const kind = types.kind(type);
        if (kind.same(kindVoid)) {
            reports.report(reason.missing(site));
            return false;
        }
        if (kind.same(kindVariable)) {
            const variable = types.variable(type);
            if (this.require(variable.declaration, variable.position, reason)
                && this.dependencies.lookup(variable.declaration.position, variable.position) !== null) this.ready.append(type);
        }
        return true;
    }

    forward(this: mut<ValueRequirements>, types: Types, owner: DeclarationId, slot: uint32, actual: TypeId, site: Span): void {
        const kind = types.kind(actual);
        if (!kind.same(kindVariable) && !kind.same(kindVoid)) return;
        appendRow(this.pending, new Forward(owner, slot, actual, site));
    }

    mark(images: uint32): SubstitutionMark {
        return new SubstitutionMark(images, this.required.count(), rowCount(this.pending), this.ready.count());
    }

    rewind(this: mut<ValueRequirements>, mark: SubstitutionMark): void {
        while (rowCount(this.pending) > mark.pending) popRow(this.pending);
        while (this.ready.count() > mark.ready) this.ready.pop();
        while (this.required.count() > mark.required) {
            this.required.pop();
            popRow(this.reasons);
        }
    }

    finishRequirements(this: mut<ValueRequirements>, types: Types, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(this.pending); index += 1) {
            const edge: Forward = rowAt(this.pending, index);
            const reason = this.get(edge.owner, edge.slot);
            if (reason !== null) {
                if (!reports.admitWork(chargeSubstitution, 1, edge.site)) return false;
                this.value(types, edge.actual, reason, reports, edge.site);
                if (reports.stopped()) return false;
                continue;
            }
            const position = rowCount(this.waiting);
            const previous = this.dependencies.insert(edge.owner.position, edge.slot, position);
            if (previous === null) appendRow(this.waiting, createList<Forward>());
            appendRow(editRow(this.waiting, previous ?? position), edge);
        }
        if (rowCount(this.pending) !== 0) this.pending = createList<Forward>();
        for (let index: uint32 = 0; index < this.ready.count(); index += 1) {
            const variable = types.variable(this.ready.at(index));
            const owner = variable.declaration;
            const slot = variable.position;
            const row = this.dependencies.lookup(owner.position, slot);
            const reason = this.get(owner, slot);
            if (row === null || reason === null) throw new Error("Missing type obligation");
            const count = rowCount(rowAt(this.waiting, row));
            for (let position: uint32 = 0; position < count; position += 1) {
                const edge: Forward = rowAt(rowAt(this.waiting, row), position);
                if (!reports.admitWork(chargeSubstitution, 1, edge.site)) return false;
                this.value(types, edge.actual, reason, reports, edge.site);
                if (reports.stopped()) return false;
            }
        }
        this.ready.clear();
        return true;
    }
}

class Forward implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly slot: uint32;
    readonly actual: TypeId;
    readonly site: Span;

    constructor(owner: DeclarationId, slot: uint32, actual: TypeId, site: Span) {
        this.owner = owner;
        this.slot = slot;
        this.actual = actual;
        this.site = site;
    }
}

class Step implements ImplicitlyCopyable {
    readonly context: Environment;
    readonly type: TypeId;
    readonly build: boolean;
    readonly sourceScope: uint32;
    readonly sourceTemplate: TypeId | null;

    private constructor(context: Environment, type: TypeId, build: boolean, sourceScope: uint32, sourceTemplate: TypeId | null) {
        this.context = context;
        this.type = type;
        this.build = build;
        this.sourceScope = sourceScope;
        this.sourceTemplate = sourceTemplate;
    }

    static visit(context: Environment, type: TypeId): Step {
        return new Step(context, type, false, context.scope, null);
    }

    static rebuild(context: Environment, type: TypeId): Step {
        return new Step(context, type, true, context.scope, null);
    }

    static resume(context: Environment, type: TypeId, scope: uint32, template: TypeId): Step {
        return new Step(context, type, false, scope, template);
    }
}

function mapped(cache: PairIndex, scope: uint32, type: TypeId): TypeId {
    const row = cache.lookup(scope, type.position);
    if (row === null) throw new Error("Unresolved substitution child");
    return new Id<TypeDomain>(row);
}

function children(types: Types, type: TypeId): uint32 {
    const kind = types.kind(type);
    if (kind.same(kindCallable)) return types.parameterCount(type);
    if (kind.same(kindUnion)) return types.alternativeCount(type);
    if (kind.same(kindApplication) || kind.same(kindFixedArray) || kind.same(kindFin) || kind.same(kindShared) || kind.same(kindWeak)
        || kind.same(kindAtomic) || kind.same(kindMutex) || kind.same(kindGuard) || kind.same(kindTask) || kind.same(kindSequence)
        || kind.same(kindError) || kind.same(kindInterface) || kind.same(kindNominal)) {
        return types.argumentCount(type);
    }
    throw new Error("Expected composite type");
}

function childAt(types: Types, type: TypeId, slot: uint32): TypeId {
    const kind = types.kind(type);
    if (kind.same(kindCallable)) return types.parameterType(type, slot);
    if (kind.same(kindUnion)) return types.alternative(type, slot);
    if (kind.same(kindApplication) || kind.same(kindFixedArray) || kind.same(kindFin) || kind.same(kindShared) || kind.same(kindWeak)
        || kind.same(kindAtomic) || kind.same(kindMutex) || kind.same(kindGuard) || kind.same(kindTask) || kind.same(kindSequence)
        || kind.same(kindError) || kind.same(kindInterface) || kind.same(kindNominal)) {
        return types.argument(type, slot);
    }
    throw new Error("Expected composite type");
}

function rebuild(types: mut<Types>, type: TypeId, scope: uint32, cache: PairIndex, items: mut<TypeList>,
    reports: mut<Reports>, site: Span): TypeId | null {
    items.clear();
    const width = children(types, type);
    if (types.kind(type).same(kindCallable)) {
        let parameters = new ParameterList();
        for (let slot: uint32 = 0; slot < width; slot += 1) {
            const original = types.parameterType(type, slot);
            parameters.append(mapped(cache, scope, original), types.parameterAccess(type, slot));
        }
        const result = mapped(cache, scope, types.resultType(type));
        const binding = projectedBinding(types, type, parameters, result, reports, site);
        return binding === null ? null : types.callable(parameters, result, binding);
    }
    for (let index: uint32 = 0; index < width; index += 1) {
        const child = childAt(types, type, index);
        items.append(mapped(cache, scope, child));
    }
    const kind = types.kind(type);
    if (kind.library()) return types.library(kind, items);
    if (kind.same(kindNominal) || kind.same(kindInterface)) {
        const owner = types.nominalOwner(type);
        return types.nominal(owner, items, kind);
    }
    return types.union(items, reports, site);
}

export class Substitutions {
    private cache: PairIndex;
    private items: TypeList;
    private obligations: ValueRequirements | null;

    constructor(obligations: owned<ValueRequirements | null>) {
        this.cache = new PairIndex();
        this.items = new IdList<TypeDomain>();
        this.obligations = move(obligations);
    }

    requirement(owner: DeclarationId, slot: uint32): ValuePosition | null {
        if (this.obligations === null) throw new Error("Missing signature obligations");
        return this.obligations.get(owner, slot);
    }

    requirements(this: mut<Substitutions>): mut<ValueRequirements> {
        if (this.obligations === null) throw new Error("Missing signature obligations");
        return this.obligations;
    }

    mark(): SubstitutionMark {
        if (this.obligations === null) throw new Error("Missing signature obligations");
        return this.obligations.mark(this.cache.count());
    }

    rewind(this: mut<Substitutions>, mark: SubstitutionMark): void {
        while (this.cache.count() > mark.images) this.cache.pop();
        this.requirements().rewind(mark);
    }

    member(this: mut<Substitutions>, types: mut<Types>, receiver: TypeId, template: TypeId,
        reports: mut<Reports>, site: Span): TypeId | null {
        if (types.argumentCount(receiver) === 0) return template;
        const enclosing = this.receiver(types, receiver, reports, site);
        return enclosing === null ? null : this.project(types, enclosing, template, reports, site);
    }

    receiver(this: mut<Substitutions>, types: mut<Types>, receiver: TypeId,
        reports: mut<Reports>, site: Span): Environment | null {
        const count = types.argumentCount(receiver);
        if (!reports.admitWork(chargeSubstitution, count, site)) return null;
        return types.receiverEnvironment(receiver);
    }

    renamedDomain(this: mut<Substitutions>, types: mut<Types>, owner: DeclarationId, signature: TypeId,
        representative: DeclarationId, arity: uint32, reports: mut<Reports>, site: Span): uint32 | null {
        const count = types.parameterCount(signature);
        if (arity === 0 || owner.position === representative.position || count === 0) return types.domain(signature);
        if (!reports.admitWork(chargeSubstitution, arity, site)) return null;
        let variables = new IdList<TypeDomain>();
        for (let position: uint32 = 0; position < arity; position += 1) {
            variables.append(types.parameter(representative, position));
        }
        const environment = types.environment(owner, variables, null);
        let parameters = new IdList<TypeDomain>();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const template = types.parameterType(signature, slot);
            const type = this.project(types, environment, template, reports, site);
            if (type === null) return null;
            parameters.append(type);
        }
        return types.internSequence(parameters);
    }

    private accepts(this: mut<Substitutions>, types: Types, owner: DeclarationId, slot: uint32, actual: TypeId,
        reports: mut<Reports>, site: Span): boolean {
        if (types.kind(actual).same(kindWildcard)) return true;
        if (types.constructorArity(actual) !== types.bounds.binderArity(owner, slot)
            || !sameTypeId(types.staticDomain(actual), types.bounds.binderDomain(owner, slot))) return false;
        if (this.obligations === null) return true;
        const reason = this.obligations.get(owner, slot);
        if (reason === null) this.obligations.forward(types, owner, slot, actual, site);
        else if (!this.obligations.value(types, actual, reason, reports, site)) return false;
        return true;
    }

    private validate(this: mut<Substitutions>, types: Types, owner: DeclarationId, actuals: TypeList,
        reports: mut<Reports>, site: Span): boolean {
        if (!reports.admitWork(chargeSubstitution, actuals.count(), site)) return false;
        for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
            if (!this.accepts(types, owner, slot, actuals.at(slot), reports, site)) return false;
        }
        return true;
    }

    validateInstance(this: mut<Substitutions>, types: Types, actuals: Environment,
        reports: mut<Reports>, site: Span): boolean {
        if (!reports.admitWork(chargeSubstitution, actuals.count, site)) return false;
        for (let slot: uint32 = 0; slot < actuals.count; slot += 1) {
            if (!this.accepts(types, actuals.owner, slot, types.substitutionArgument(actuals, slot), reports, site)) return false;
        }
        return true;
    }

    implementation(this: mut<Substitutions>, types: mut<Types>, contract: TypeId, receiver: TypeId, argumentsList: TypeList,
        reports: mut<Reports>, site: Span): Environment | null {
        const owner = types.selfOwner(contract);
        if (!this.validate(types, owner, argumentsList, reports, site)) return null;
        return types.environment(owner, argumentsList, receiver);
    }

    bind(this: mut<Substitutions>, types: mut<Types>, owner: DeclarationId, actuals: TypeList,
        reports: mut<Reports>, site: Span): Environment | null {
        if (!this.validate(types, owner, actuals, reports, site)) return null;
        return types.environment(owner, actuals, null);
    }

    apply(this: mut<Substitutions>, types: mut<Types>, owner: DeclarationId, template: TypeId,
        actuals: TypeList, reports: mut<Reports>, site: Span): TypeId | null {
        const bound = this.bind(types, owner, actuals, reports, site);
        return bound === null ? null : this.project(types, bound, template, reports, site);
    }

    private expand(this: mut<Substitutions>, types: mut<Types>, context: Environment, type: TypeId,
        pending: mut<List<Step>>, reports: mut<Reports>, site: Span): boolean {
        const head = mapped(this.cache, context.scope, types.applicationHead(type));
        let argumentsList = new IdList<TypeDomain>();
        for (let index: uint32 = 0; index < types.argumentCount(type); index += 1) {
            argumentsList.append(mapped(this.cache, context.scope, types.argument(type, index)));
        }
        if (types.kind(head).same(kindVariable)) {
            const application = types.application(head, argumentsList);
            this.cache.insert(context.scope, type.position, application.position);
            return true;
        }
        if (types.kind(head).same(kindWildcard)) {
            reports.report(Finding.plain(issueSIG10, site, null));
            return false;
        }
        const target = types.constructorInfo(head);
        if (!this.validate(types, target.declaration, argumentsList, reports, site)) return false;
        if (!reports.admitWork(chargeSubstitution, 1, site)) return false;
        const environment = types.environment(target.declaration, argumentsList, null);
        const scope = environment.scope;
        const prior = this.cache.lookup(scope, target.template.position);
        if (prior !== null) {
            this.cache.insert(context.scope, type.position, prior);
        } else {
            appendRow(pending, Step.resume(context, type, scope, target.template));
            appendRow(pending, Step.visit(environment, target.template));
        }
        return true;
    }

    project(this: mut<Substitutions>, types: mut<Types>, environment: Environment, template: TypeId,
        reports: mut<Reports>, site: Span): TypeId | null {
        const key = environment.scope;
        if (!reports.admitWork(chargeSubstitution, 1, site)) return null;
        const previous = this.cache.lookup(key, template.position);
        if (previous !== null) return new Id<TypeDomain>(previous);
        let pending = createList<Step>();
        appendRow(pending, Step.visit(environment, template));
        while (rowCount(pending) !== 0) {
            const step = popRow(pending);
            const type = step.type;
            const context = step.context;
            const scope = context.scope;
            if (this.cache.lookup(scope, type.position) !== null) continue;
            if (step.sourceTemplate !== null) {
                const result = mapped(this.cache, step.sourceScope, step.sourceTemplate);
                this.cache.insert(scope, type.position, result.position);
                continue;
            }
            const kind = types.kind(type);
            if (step.build) {
                if (kind.same(kindApplication)) {
                    if (!this.expand(types, context, type, pending, reports, site)) return null;
                    continue;
                }
                const result = rebuild(types, type, step.sourceScope, this.cache, this.items, reports, site);
                if (result === null) return null;
                this.cache.insert(scope, type.position, result.position);
            } else if (kind.same(kindCallable) || kind.same(kindUnion) || kind.same(kindNominal) || kind.same(kindInterface) || kind.same(kindApplication) || kind.library()) {
                const width = children(types, type);
                if (!reports.admitWork(chargeSubstitution, width, site)) return null;
                appendRow(pending, Step.rebuild(context, type));
                if (kind.same(kindCallable) || kind.same(kindApplication)) {
                    if (!reports.admitWork(chargeSubstitution, 1, site)) return null;
                    const extra = kind.same(kindCallable) ? types.resultType(type) : types.applicationHead(type);
                    appendRow(pending, Step.visit(context, extra));
                }
                for (let end = width; end > 0; end -= 1) {
                    const child = childAt(types, type, end - 1);
                    appendRow(pending, Step.visit(context, child));
                }
            } else if (kind.same(kindSelf) && context.self !== null && types.selfOwner(type).position === context.owner.position) {
                this.cache.insert(scope, type.position, context.self.position);
            } else if (kind.same(kindVariable)) {
                const variable = types.variable(type);
                const image = variable.declaration.position === context.owner.position ? types.substitutionArgument(context, variable.position) : type;
                this.cache.insert(scope, type.position, image.position);
            } else {
                this.cache.insert(scope, type.position, type.position);
            }
        }
        return mapped(this.cache, key, template);
    }
}
