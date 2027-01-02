import { Request } from "../rows/environments.js";
import { fit, FitSite } from "../formation/static.js";
import { modeExact, NumericConversion } from "../domains/operators.js";
import { StaticInput, ConditionInput, ConstructorInput } from "../formation/bounds.js";
import {
    Application,
    Refinement,
    BaseSet,
    BaseProjection,
    BoundEntry,
    ConstructorType,
    EquationHead,
    Equal,
    Claim,
    Fields,
    Together,
    conditionTerms,
    Either,
    SelectedCall,
    noArguments,
    ClassType,
    InterfaceType,
    LibraryType,
    RecordType,
    SelfType,
    Signature,
    UnionType,
    Variable,
    StaticCalculation,
    children,
    singleChild,
    TypeRange,
    sameTypeId,
    type TypeId,
    type TypeRow,
    ParameterList,
    type TypeList,
} from "../rows/type-rows.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { projectedBinding, ResultProjection } from "./origin-projection.js";
import { chargeSubstitution } from "../../diagnostics/dimensions.js";
import { issueSIG03, issueSIG10 } from "../../diagnostics/codes.js";
import { kindInterface, kindNominal, kindVariable, kindWildcard } from "../domains/domains.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import {
    is,
    move,
    Error,
    type borrow,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount, rowAt, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Environment } from "../rows/environments.js";
import type { Types } from "../formation/formation.js";
import { sized, type SubstitutionMark, type ValuePosition, type ValueRequirements } from "./requirements.js";

export class Omitted implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly count: uint32;
    readonly required: uint32;
    readonly declared: Span;

    constructor(owner: DeclarationId, count: uint32, required: uint32, declared: Span) {
        this.owner = owner;
        this.count = count;
        this.required = required;
        this.declared = declared;
    }
}

// A conjunction can determine its subject with any equality. An
// alternative must determine the same subject along every path.
class EqualityStep implements ImplicitlyCopyable {
    readonly term: TypeId;
    readonly fold: boolean;

    constructor(term: TypeId, fold: boolean) {
        this.term = term;
        this.fold = fold;
    }
}

export function determined(types: Types, predicate: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
    let pending = createList<EqualityStep>();
    let answers = createList<TypeId | null>();
    appendRow(pending, new EqualityStep(predicate, false));
    while (rowCount(pending) !== 0) {
        const step = popRow(pending);
        const shape = types.at(step.term).shape;
        if (!is<Together | Either>(shape)) {
            appendRow<TypeId | null>(answers, is<Equal>(shape) ? shape.expected : null);
            continue;
        }
        const parts = conditionTerms(shape);
        if (!step.fold) {
            if (!reports.admitWork(chargeSubstitution, parts.count, site)) {
                return null;
            }
            appendRow(pending, new EqualityStep(step.term, true));
            for (let i: uint32 = 0; i < parts.count; i += 1) {
                appendRow(pending, new EqualityStep(types.argument(parts, i), false));
            }
            continue;
        }
        let result: TypeId | null = null;
        let conflict = false;
        for (let i: uint32 = 0; i < parts.count; i += 1) {
            const term: TypeId | null = popRow(answers);
            if (term === null) {
                conflict = conflict || is<Either>(shape);
            } else if (result !== null && !result.same(term)) {
                conflict = true;
            } else {
                result = term;
            }
        }
        appendRow<TypeId | null>(answers, conflict ? null : result);
    }
    return popRow(answers);
}

// Decide readiness on the declaration template, before caller terms are
// substituted. A caller can itself mention parameters of the same owner.
function ready(types: Types, scope: Environment, term: TypeId, reports: mut<Reports>, site: Span): boolean {
    let work = new IdList<TypeRow>();
    let seen = new PairIndex();
    work.append(term);
    while (work.count() !== 0) {
        const id = work.pop();
        if (!types.open(id) || seen.insert(id.position, 0, 0) !== null) {
            continue;
        }
        if (!reports.admitWork(chargeSubstitution, 1, site)) {
            return false;
        }
        const shape = types.at(id).shape;
        if (is<Variable>(shape) && shape.declaration.same(scope.owner) && shape.position < scope.actuals.count) {
            const actual = types.argument(scope.actuals, shape.position);
            if (types.kind(actual).same(kindWildcard)) {
                return false;
            }
            continue;
        }
        const single = singleChild(shape);
        if (single !== null) {
            work.append(single);
        }
        const parts = children(shape);
        if (parts !== null) {
            for (let i: uint32 = 0; i < parts.count; i += 1) {
                work.append(types.argument(parts, i));
            }
        }
        const selection = is<Refinement>(shape) ? shape.call : is<StaticCalculation>(shape) ? shape.operation : null;
        if (is<SelectedCall>(selection)) {
            const actuals = selection.actuals;
            for (let i: uint32 = 0; i < actuals.count; i += 1) {
                work.append(types.argument(actuals, i));
            }
        }
    }
    return true;
}

export class Renaming implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly representative: DeclarationId;
    readonly arity: uint32;

    constructor(owner: DeclarationId, representative: DeclarationId, arity: uint32) {
        this.owner = owner;
        this.representative = representative;
        this.arity = arity;
    }
}

export class Implementation implements ImplicitlyCopyable {
    readonly contract: TypeId;
    readonly receiver: TypeId;

    constructor(contract: TypeId, receiver: TypeId) {
        this.contract = contract;
        this.receiver = receiver;
    }
}

// Lifting moves a term under new binders without capturing its free entries.
class Lift implements ImplicitlyCopyable {
    readonly amount: uint32;

    constructor(amount: uint32) {
        this.amount = amount;
    }
}

// An environment substitutes declaration variables. A range opens a binder.
// Depth counts the binders crossed since this particular walk began.
type Action = Environment | TypeRange | Lift;

class Walk implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly action: Action;
    readonly depth: uint32;

    constructor(scope: uint32, action: Action, depth: uint32) {
        this.scope = scope;
        this.action = action;
        this.depth = depth;
    }
}

class Visit implements ImplicitlyCopyable {
    readonly context: Walk;
    readonly type: TypeId;

    constructor(context: Walk, type: TypeId) {
        this.context = context;
        this.type = type;
    }
}

class Rebuild implements ImplicitlyCopyable {
    readonly target: Visit;

    readonly scope: uint32;

    constructor(target: Visit, scope: uint32) {
        this.scope = scope;
        this.target = target;
    }
}

class Resume implements ImplicitlyCopyable {
    readonly target: Visit;
    readonly source: Visit;

    constructor(target: Visit, source: Visit) {
        this.target = target;
        this.source = source;
    }
}

type Step = Visit | Rebuild | Resume;

function mapped(cache: PairIndex, scope: uint32, type: TypeId): TypeId {
    const row = cache.lookup(scope, type.position);
    if (row === null) {
        throw new Error("Unresolved substitution child");
    }
    return new Id<TypeRow>(row);
}

// A constructor supplied in the prefix has already expanded. Never guess one by reversing an alias. Records have the same head
// if they have the same names.
export function sameHead(types: Types, pattern: TypeId, actual: TypeId): boolean {
    const p = types.at(pattern).shape;
    const a = types.at(actual).shape;
    if (is<ClassType>(p)) {
        return is<ClassType>(a) && p.declaration.same(a.declaration);
    }
    if (is<InterfaceType>(p)) {
        return is<InterfaceType>(a) && p.declaration.same(a.declaration);
    }
    if (is<LibraryType>(p)) {
        return is<LibraryType>(a) && p.family.same(a.family);
    }
    if (is<RecordType>(p)) {
        return is<RecordType>(a) && p.names.set === a.names.set;
    }
    return is<Application>(p) && is<Application>(a) && p.head.same(a.head);
}

// Reuse the original constructor when mapping its children in either direction.
export function assembledType(
    types: mut<Types>,
    type: TypeId,
    items: TypeList,
    reports: mut<Reports>,
    site: Span,
): TypeId | null {
    const shape = types.at(type).shape;
    if (is<Application>(shape)) {
        return types.application(shape.head, items);
    }
    if (is<LibraryType>(shape)) {
        const kind = types.kind(type);
        return types.library(kind, items);
    }
    if (is<ClassType>(shape)) {
        return types.nominal(shape.declaration, items, kindNominal);
    }
    if (is<InterfaceType>(shape)) {
        return types.nominal(shape.declaration, items, kindInterface);
    }
    if (is<UnionType>(shape)) {
        return types.union(items, reports, site);
    }
    if (is<BaseSet>(shape)) {
        const members = types.list(items);
        return types.predicate(new BaseSet(members));
    }
    if (is<RecordType>(shape)) {
        return types.recordOf(shape.names, items);
    }
    if (is<Together | Either>(shape)) {
        const terms = types.list(items);
        return types.predicate(is<Together>(shape) ? new Together(terms) : new Either(terms));
    }
    throw new Error("Unexpected substitution target");
}

// Rebuild a term from the known images of its children. Substitution
// and ordered reduction share one reconstruction, including callable
// origins, contracts, static operations and the selected receiver.
// Each traversal owns its cache and its choice of which children to visit.
export class Images {
    private cache: borrow<PairIndex, cache>;
    private items: mut<TypeList, items>;

    constructor(cache: PairIndex, items: mut<TypeList>) {
        this.cache = cache;
        this.items = items;
    }

    rebuild(
        this: mut<Images>,
        types: mut<Types>,
        type: TypeId,
        scope: uint32,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const result = this.base(types, type, scope, reports, site);
        const contract = types.at(type).contract;
        return result === null || contract === null
            ? result
            : types.qualify(result, contract.sends, contract.shares, contract.once);
    }

    private base(
        this: mut<Images>,
        types: mut<Types>,
        type: TypeId,
        scope: uint32,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const definition: borrow<TypeRow> = types.at(type);
        const shape = definition.shape;
        if (is<BaseProjection>(shape)) {
            return types.baseOf(mapped(this.cache, scope, shape.subject));
        }
        if (is<Equal>(shape)) {
            const expected = mapped(this.cache, scope, shape.expected);
            return types.predicate(new Equal(expected));
        }
        if (is<Claim>(shape)) {
            const contract = mapped(this.cache, scope, shape.contract);
            return types.predicate(new Claim(contract));
        }
        if (is<Fields>(shape)) {
            const record = mapped(this.cache, scope, shape.record);
            return types.predicate(new Fields(record));
        }
        if (is<ConstructorType>(shape)) {
            const template = mapped(this.cache, scope, shape.template);
            return types.constructorType(shape.declaration, shape.entries, template);
        }
        const parts = children(definition.shape) ?? noArguments;
        const width = parts.count;
        if (is<Signature>(shape)) {
            let parameters = new ParameterList();
            for (let slot: uint32 = 0; slot < width; slot += 1) {
                const original = types.input(type, slot);
                parameters.append(mapped(this.cache, scope, original.type), original.access);
            }
            const result = mapped(this.cache, scope, shape.result);
            const output = new ResultProjection(type, result);
            const binding = projectedBinding(types, output, parameters, reports, site);
            return binding === null ? null : types.callable(parameters, result, binding);
        }
        this.items.clear();
        for (let index: uint32 = 0; index < width; index += 1) {
            const child = types.argument(parts, index);
            this.items.append(mapped(this.cache, scope, child));
        }
        if (is<Refinement>(shape)) {
            const inputs = types.list(this.items);
            const call = shape.call;
            const receiver = call.self === null ? null : mapped(this.cache, scope, call.self);
            this.items.clear();
            for (let i: uint32 = 0; i < call.actuals.count; i += 1) {
                this.items.append(mapped(this.cache, scope, types.argument(call.actuals, i)));
            }
            const actuals = types.list(this.items);
            const closed = types.refined(
                shape.base,
                new SelectedCall(call.target, receiver, actuals, call.selection),
                inputs,
            );
            const origin = types.calculations.origin(type);
            if (origin !== null) {
                types.calculations.locate(closed, origin);
            }
            return closed;
        }
        if (is<StaticCalculation>(shape)) {
            const operands = types.list(this.items);
            const op = shape.operation;
            if (is<NumericConversion>(op) && op.policy.same(modeExact)) {
                const use = new FitSite(types.calculations.fitSite(type), site);
                return fit(types, this.items.at(0), shape.domain, use, reports);
            }
            let operation = op;
            if (is<SelectedCall>(op)) {
                const receiver = op.self === null ? null : mapped(this.cache, scope, op.self);
                this.items.clear();
                for (let i: uint32 = 0; i < op.actuals.count; i += 1) {
                    this.items.append(mapped(this.cache, scope, types.argument(op.actuals, i)));
                }
                const actuals = types.list(this.items);
                operation = new SelectedCall(op.target, receiver, actuals, op.selection);
            }
            const result = types.computation(new StaticCalculation(operation, operands, shape.domain));
            const answer = types.calculations.answer(result);
            if (answer !== null) {
                return answer;
            }
            if (is<SelectedCall>(operation)) {
                const origin = types.calculations.origin(type);
                if (origin !== null) {
                    types.calculations.locate(result, origin);
                    if (types.calculations.resolving && !types.open(result) && reports.suspend()) {
                        const receiver = operation.self;
                        const scope =
                            receiver === null
                                ? types.environment(operation.target, this.items, null)
                                : types.receiverEnvironment(receiver);
                        types.calculations.blocked = Request.value(result, scope, origin, site);
                        return null;
                    }
                }
            }
            return result;
        }
        return assembledType(types, type, this.items, reports, site);
    }
}

export class Substitutions {
    private projections: PairIndex;
    private openings: PairIndex;
    private lifts: PairIndex;
    private cache: PairIndex;
    private items: TypeList;
    private obligations: ValueRequirements | null;

    constructor(obligations: owned<ValueRequirements | null>) {
        this.projections = new PairIndex();
        this.openings = new PairIndex();
        this.lifts = new PairIndex();
        this.cache = new PairIndex();
        this.items = new IdList<TypeRow>();
        this.obligations = move(obligations);
    }

    private walk(this: mut<Substitutions>, action: Action, depth: uint32): Walk {
        const next = this.projections.count() + this.openings.count() + this.lifts.count();
        if (is<Environment>(action)) {
            const key = this.projections.insert(action.scope, depth, next);
            return new Walk(key ?? next, action, depth);
        }
        if (is<TypeRange>(action)) {
            const key = this.openings.insert(action.domain, depth, next);
            return new Walk(key ?? next, action, depth);
        }
        const key = this.lifts.insert(action.amount, depth, next);
        return new Walk(key ?? next, action, depth);
    }

    requirement(owner: DeclarationId, slot: uint32): ValuePosition | null {
        if (this.obligations === null) {
            throw new Error("Missing signature obligations");
        }
        return this.obligations.get(owner, slot);
    }

    requirements(this: mut<Substitutions>): mut<ValueRequirements> {
        if (this.obligations === null) {
            throw new Error("Missing signature obligations");
        }
        return this.obligations;
    }

    mark(this: mut<Substitutions>): SubstitutionMark {
        if (this.obligations === null) {
            throw new Error("Missing signature obligations");
        }
        return this.obligations.mark(this.cache.count());
    }

    rewind(this: mut<Substitutions>, mark: SubstitutionMark): void {
        // A cached image would skip validation when the same application is
        // tried again. Discard the lookups but keep every interned type id.
        const images = this.requirements().rewind(mark);
        while (this.cache.count() > images) {
            this.cache.pop();
        }
    }

    member(
        this: mut<Substitutions>,
        types: mut<Types>,
        receiver: TypeId,
        template: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        if (types.argumentCount(receiver) === 0) {
            return template;
        }
        const enclosing = this.receiver(types, receiver, reports, site);
        return enclosing === null ? null : this.project(types, enclosing, template, reports, site);
    }

    receiver(
        this: mut<Substitutions>,
        types: mut<Types>,
        receiver: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        const count = types.argumentCount(receiver);
        if (!reports.admitWork(chargeSubstitution, count, site)) {
            return null;
        }
        return types.receiverEnvironment(receiver);
    }

    renamedDomain(
        this: mut<Substitutions>,
        types: mut<Types>,
        rename: Renaming,
        signature: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): uint32 | null {
        const arity = rename.arity;
        const representative = rename.representative;
        const owner = rename.owner;
        const count = types.parameterCount(signature);
        if (arity === 0 || owner.position === representative.position || count === 0) {
            return types.domain(signature);
        }
        if (!reports.admitWork(chargeSubstitution, arity, site)) {
            return null;
        }
        let variables = new IdList<TypeRow>();
        for (let position: uint32 = 0; position < arity; position += 1) {
            variables.append(types.parameter(representative, position));
        }
        const environment = types.environment(owner, variables, null);
        let parameters = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const template = types.parameterType(signature, slot);
            const type = this.project(types, environment, template, reports, site);
            if (type === null) {
                return null;
            }
            parameters.append(type);
        }
        return types.internSequence(parameters);
    }

    private accepts(
        this: mut<Substitutions>,
        types: Types,
        parameter: Variable,
        actual: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const owner = parameter.declaration;
        const slot = parameter.position;
        if (types.kind(actual).same(kindWildcard)) {
            return true;
        }
        const input = types.bounds.domain(owner, slot);
        if (is<ConstructorInput>(input)) {
            return types.constructorArity(actual) === input.entries.count;
        }
        if (is<StaticInput>(input)) {
            return sameTypeId(types.staticDomain(actual), input.domain);
        }
        if (is<ConditionInput>(input)) {
            return types.condition(actual);
        }
        if (types.constructorArity(actual) !== 0 || types.staticDomain(actual) !== null || types.condition(actual)) {
            return false;
        }
        if (this.obligations === null) {
            return true;
        }
        if (!sized(types, actual, reports, site)) {
            return false;
        }
        const reason = this.obligations.get(owner, slot);
        if (reason === null) {
            this.obligations.forward(types, owner, slot, actual, site);
        } else if (!this.obligations.value(types, actual, reason, reports, site)) {
            return false;
        }
        return true;
    }

    private validate(
        this: mut<Substitutions>,
        types: Types,
        owner: DeclarationId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        if (!reports.admitWork(chargeSubstitution, actuals.count(), site)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
            if (!this.accepts(types, new Variable(owner, slot, false), actuals.at(slot), reports, site)) {
                return false;
            }
        }
        return true;
    }

    implementation(
        this: mut<Substitutions>,
        types: mut<Types>,
        match: Implementation,
        argumentsList: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        const owner = types.selfOwner(match.contract);
        if (!this.validate(types, owner, argumentsList, reports, site)) {
            return null;
        }
        return types.environment(owner, argumentsList, match.receiver);
    }

    // For the types of a call that it has found so far.
    answers(
        this: mut<Substitutions>,
        types: mut<Types>,
        owner: DeclarationId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        if (!this.validate(types, owner, actuals, reports, site)) {
            return null;
        }
        return types.answers(owner, actuals);
    }

    bind(
        this: mut<Substitutions>,
        types: mut<Types>,
        owner: DeclarationId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        if (!this.validate(types, owner, actuals, reports, site)) {
            return null;
        }
        return types.environment(owner, actuals, null);
    }

    private solution(
        this: mut<Substitutions>,
        types: mut<Types>,
        scope: Environment,
        slot: uint32,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const formal = types.parameterAt(scope.owner, slot);
        if (formal === null) {
            return null;
        }
        const count = rowCount(types.bounds.conditions(formal));
        for (let i: uint32 = 0; i < count; i += 1) {
            const test: TypeId = rowAt(types.bounds.conditions(formal), i).predicate;
            const candidate = determined(types, test, site, reports) ?? test;
            if (!ready(types, scope, candidate, reports, site)) {
                continue;
            }
            const value = this.project(types, scope, candidate, reports, site);
            if (value === null) {
                return null;
            }
            const answer = candidate.same(test) ? determined(types, value, site, reports) : value;
            if (answer !== null) {
                return answer;
            }
        }
        const fallback = types.bounds.defaultType(scope.owner, slot);
        return fallback !== null && ready(types, scope, fallback, reports, site)
            ? this.project(types, scope, fallback, reports, site)
            : null;
    }

    complete(
        this: mut<Substitutions>,
        types: mut<Types>,
        inputs: Omitted,
        actuals: mut<TypeList>,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const first = actuals.count();
        if (first >= inputs.count) {
            return true;
        }
        const hole = types.wildcard();
        while (actuals.count() < inputs.count) {
            actuals.append(hole);
        }
        let left = inputs.count - first;
        while (left !== 0) {
            const before = left;
            if (!reports.admitWork(chargeSubstitution, inputs.count - first, site)) {
                return false;
            }
            for (let slot = first; slot < inputs.count; slot += 1) {
                if (!actuals.at(slot).same(hole)) {
                    continue;
                }
                const scope = types.environment(inputs.owner, actuals, null);
                const answer = this.solution(types, scope, slot, reports, site);
                if (answer !== null && !answer.same(hole)) {
                    actuals.replace(slot, answer);
                    left -= 1;
                }
            }
            if (left === before) {
                if (first < inputs.required && !reports.stopped()) {
                    reports.report(Finding.difference(issueSIG03, site, inputs.declared, inputs.required, first));
                }
                return false;
            }
        }
        return true;
    }

    private expand(
        this: mut<Substitutions>,
        types: mut<Types>,
        visit: Visit,
        pending: mut<List<Step>>,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const type = visit.type;
        const context = visit.context;
        const head = mapped(this.cache, context.scope, types.applicationHead(type));
        let argumentsList = new IdList<TypeRow>();
        for (let index: uint32 = 0; index < types.argumentCount(type); index += 1) {
            argumentsList.append(mapped(this.cache, context.scope, types.argument(type, index)));
        }
        if (is<Lift>(context.action)) {
            const lifted = types.application(head, argumentsList);
            this.cache.insert(context.scope, type.position, lifted.position);
            return true;
        }
        const source = this.open(types, head, argumentsList, reports, site);
        if (source === null) {
            return false;
        }
        if (is<Visit>(source)) {
            appendRow<Step>(pending, new Resume(visit, source));
            appendRow<Step>(pending, source);
        } else {
            this.cache.insert(context.scope, type.position, source.position);
        }
        return true;
    }

    private open(
        this: mut<Substitutions>,
        types: mut<Types>,
        head: TypeId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Visit | TypeId | null {
        if (types.kind(head).same(kindVariable) || is<BoundEntry | EquationHead>(types.at(head).shape)) {
            return types.application(head, actuals);
        }
        if (types.kind(head).same(kindWildcard)) {
            reports.report(Finding.plain(issueSIG10, site, null));
            return null;
        }
        const target = types.constructorInfo(head);
        if (actuals.count() !== target.entries.count) {
            throw new Error("Unexpected constructor arity");
        }
        if (!reports.admitWork(chargeSubstitution, target.entries.count, site)) {
            return null;
        }
        // The declaration owns the domains. Only the binder owns the holes.
        for (let i: uint32 = 0; i < target.entries.count; i += 1) {
            const entry = types.variable(types.argument(target.entries, i));
            const argument = actuals.at(i);
            if (!is<BoundEntry>(types.at(argument).shape) && !this.accepts(types, entry, argument, reports, site)) {
                return null;
            }
        }
        const range = types.list(actuals);
        return new Visit(this.walk(range, 0), target.template);
    }

    private descend(types: Types, context: Walk, range: TypeRange, pending: mut<List<Step>>): void {
        for (let end = range.count; end > 0; end -= 1) {
            appendRow<Step>(pending, new Visit(context, types.argument(range, end - 1)));
        }
    }

    private visit(
        this: mut<Substitutions>,
        types: mut<Types>,
        target: Visit,
        pending: mut<List<Step>>,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const type = target.type;
        const context = target.context;
        const shape = types.at(type).shape;
        const parts = children(shape);
        const extra = singleChild(shape);
        const op = is<Refinement>(shape) ? shape.call : is<StaticCalculation>(shape) ? shape.operation : null;
        const actuals = is<SelectedCall>(op) ? op.actuals : noArguments;
        if (parts !== null || extra !== null) {
            const range = parts ?? noArguments;
            const work = range.count + actuals.count;
            if (!reports.admitWork(chargeSubstitution, extra === null ? work : work + 1, site)) {
                return false;
            }
            const body = is<ConstructorType>(shape) ? this.walk(context.action, context.depth + 1) : context;
            appendRow<Step>(pending, new Rebuild(target, body.scope));
            if (extra !== null) {
                appendRow<Step>(pending, new Visit(body, extra));
            }
            this.descend(types, context, actuals, pending);
            this.descend(types, context, range, pending);
            return true;
        }
        const action = context.action;
        const depth = context.depth;
        let image = type;
        let inserted = false;
        if (is<Environment>(action)) {
            if (is<SelfType>(shape) && action.self !== null && shape.owner.same(action.owner)) {
                image = action.self;
                inserted = true;
            } else if (
                is<Variable>(shape) &&
                !action.local &&
                shape.declaration.same(action.owner) &&
                shape.asked === action.asked &&
                shape.position < action.count
            ) {
                image = types.substitutionArgument(action, shape.position);
                inserted = true;
            }
        } else if (is<BoundEntry>(shape) && shape.depth >= depth) {
            if (is<Lift>(action)) {
                image = types.boundEntry(shape.depth + action.amount, shape.position);
            } else if (shape.depth > depth) {
                image = types.boundEntry(shape.depth - 1, shape.position);
            } else {
                image = types.argument(action, shape.position);
                inserted = true;
            }
        }
        if (inserted && depth !== 0) {
            const source = new Visit(this.walk(new Lift(depth), 0), image);
            appendRow<Step>(pending, new Resume(target, source));
            appendRow<Step>(pending, source);
            return true;
        }
        this.cache.insert(context.scope, type.position, image.position);
        return true;
    }

    // Open a concrete constructor directly using the same work list as an indirect application.
    apply(
        this: mut<Substitutions>,
        types: mut<Types>,
        constructor: TypeId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const source = this.open(types, constructor, actuals, reports, site);
        if (!is<Visit>(source)) {
            return source;
        }
        const result = this.perform(types, source, reports, site);
        const inputs = source.context.action;
        if (
            result !== null &&
            is<TypeRange>(inputs) &&
            this.cache.lookup(source.context.scope, source.type.position) !== null
        ) {
            types.recordOpening(constructor, inputs, result);
        }
        return result;
    }

    // Complete an interface default relative to the subject of a bound.
    // An empty list changes only interface self, never an enclosing argument.
    relative(
        this: mut<Substitutions>,
        types: mut<Types>,
        formal: TypeId,
        predicate: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): TypeId | null {
        let pending = new IdList<TypeRow>();
        pending.append(predicate);
        let result = predicate;
        while (pending.count() !== 0) {
            const shape = types.at(pending.pop()).shape;
            if (is<Together | Either>(shape)) {
                const group = conditionTerms(shape);
                for (let i: uint32 = 0; i < group.count; i += 1) {
                    pending.append(types.argument(group, i));
                }
            } else if (is<Claim>(shape)) {
                const owner = types.nominalOwner(shape.contract);
                if (types.argumentCount(shape.contract) !== 0) {
                    const env = types.environment(owner, new IdList<TypeRow>(), formal);
                    const applied = this.project(types, env, result, reports, site);
                    if (applied === null) {
                        return null;
                    }
                    result = applied;
                }
            }
        }
        return result;
    }

    project(
        this: mut<Substitutions>,
        types: mut<Types>,
        environment: Environment,
        template: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const source = new Visit(this.walk(environment, 0), template);
        return this.perform(types, source, reports, site);
    }

    private perform(
        this: mut<Substitutions>,
        types: mut<Types>,
        source: Visit,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        if (!reports.admitWork(chargeSubstitution, 1, site)) {
            return null;
        }
        const template = source.type;
        const key = source.context.scope;
        const previous = this.cache.lookup(key, template.position);
        if (previous !== null) {
            return new Id<TypeRow>(previous);
        }
        let keep: uint32 | null = null;
        let pending = createList<Step>();
        appendRow<Step>(pending, source);
        while (rowCount(pending) !== 0) {
            const step = popRow(pending);
            if (is<Visit>(step)) {
                if (this.cache.lookup(step.context.scope, step.type.position) !== null) {
                    continue;
                }
                if (!this.visit(types, step, pending, reports, site)) {
                    return null;
                }
            } else if (is<Resume>(step)) {
                const result = mapped(this.cache, step.source.context.scope, step.source.type);
                const inputs = step.source.context.action;
                if (keep === null && is<TypeRange>(inputs)) {
                    const head = mapped(this.cache, step.target.context.scope, types.applicationHead(step.target.type));
                    types.recordOpening(head, inputs, result);
                }
                this.cache.insert(step.target.context.scope, step.target.type.position, result.position);
            } else if (is<Rebuild>(step)) {
                if (is<Application>(types.at(step.target.type).shape)) {
                    if (!this.expand(types, step.target, pending, reports, site)) {
                        return null;
                    }
                    continue;
                }
                let images = new Images(this.cache, this.items);
                const result = images.rebuild(types, step.target.type, step.scope, reports, site);
                if (result === null) {
                    return null;
                }
                const action = step.target.context.action;
                if (
                    types.calculations.resolving &&
                    is<Environment>(action) &&
                    !action.local &&
                    !action.asked &&
                    !action.actuals.open &&
                    !types.open(result) &&
                    is<StaticCalculation>(types.at(result).shape)
                ) {
                    const origin = types.calculations.definition(step.target.type, action.owner);
                    if (origin !== null && reports.suspend()) {
                        types.calculations.blocked = Request.value(result, action, origin, site);
                        return null;
                    }
                }
                // Images that depend on a pending calculation or unprojected
                // result path belong only to this walk.
                const shape = types.at(result).shape;
                if (
                    keep === null &&
                    (is<StaticCalculation>(shape) ||
                        (is<Signature>(shape) && types.resultBinding(result).needsProjection()))
                ) {
                    keep = this.cache.count();
                }
                this.cache.insert(step.target.context.scope, step.target.type.position, result.position);
            }
        }
        const image = mapped(this.cache, key, template);
        if (keep !== null) {
            while (this.cache.count() > keep) {
                this.cache.pop();
            }
        }
        return image;
    }
}
