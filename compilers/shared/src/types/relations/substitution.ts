import { StaticInput, ConditionInput, ConstructorInput } from "../formation/bounds.js";
import {
    Application,
    ConstructorType,
    Equal,
    Claim,
    Fields,
    Together,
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
    type TypeRange,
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
import { issueSIG10 } from "../../diagnostics/codes.js";
import { kindInterface, kindNominal, kindVariable, kindWildcard } from "../domains/domains.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { is, move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Environment } from "../rows/environments.js";
import type { Types } from "../formation/formation.js";
import { sized, type SubstitutionMark, type ValuePosition, type ValueRequirements } from "./requirements.js";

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

class Visit implements ImplicitlyCopyable {
    readonly context: Environment;
    readonly type: TypeId;

    constructor(context: Environment, type: TypeId) {
        this.context = context;
        this.type = type;
    }
}

class Rebuild implements ImplicitlyCopyable {
    readonly target: Visit;
    readonly parts: TypeRange;

    constructor(target: Visit, parts: TypeRange) {
        this.target = target;
        this.parts = parts;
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
    if (is<RecordType>(shape)) {
        return types.recordOf(shape.names, items);
    }
    if (is<Together | Either>(shape)) {
        const terms = types.list(items);
        return types.predicate(is<Together>(shape) ? new Together(terms) : new Either(terms));
    }
    throw new Error("Unexpected substitution target");
}

export class Substitutions {
    private cache: PairIndex;
    private items: TypeList;
    private obligations: ValueRequirements | null;

    constructor(obligations: owned<ValueRequirements | null>) {
        this.cache = new PairIndex();
        this.items = new IdList<TypeRow>();
        this.obligations = move(obligations);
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

    // Puts the defaults behind the arguments that a use writes. False if one of them has a finding.
    complete(
        this: mut<Substitutions>,
        types: mut<Types>,
        owner: DeclarationId,
        actuals: mut<TypeList>,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        while (types.bounds.hasDefault(owner, actuals.count())) {
            const template = types.bounds.defaultType(owner, actuals.count());
            if (template === null) {
                return false;
            }
            const environment = types.environment(owner, actuals, null);
            const type = this.project(types, environment, template, reports, site);
            if (type === null) {
                return false;
            }
            actuals.append(type);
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
        if (types.equations.at(target.declaration, 0) !== null) {
            const application = types.application(head, argumentsList);
            this.cache.insert(context.scope, type.position, application.position);
            return true;
        }
        if (!reports.admitWork(chargeSubstitution, target.entries.count, site)) {
            return false;
        }
        // A partial application leaves holes in a declaration's original order.
        // Fixed positions already occur in the template and remain untouched.
        let actuals = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < target.entries.count; i += 1) {
            const entry = types.variable(types.argument(target.entries, i));
            const argument = argumentsList.at(i);
            if (!this.accepts(types, entry, argument, reports, site)) {
                return false;
            }
            while (actuals.count() < entry.position) {
                const slot = actuals.count();
                actuals.append(types.parameter(target.declaration, slot));
            }
            actuals.append(argument);
        }
        const environment = types.environment(target.declaration, actuals, null);
        const source = new Visit(environment, target.template);
        appendRow<Step>(pending, new Resume(visit, source));
        appendRow<Step>(pending, source);
        return true;
    }

    private rebuild(
        this: mut<Substitutions>,
        types: mut<Types>,
        step: Rebuild,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const type = step.target.type;
        const scope = step.target.context.scope;
        const shape = types.at(type).shape;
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
        const width = step.parts.count;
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
            const child = types.argument(step.parts, index);
            this.items.append(mapped(this.cache, scope, child));
        }
        if (is<StaticCalculation>(shape)) {
            const operands = types.list(this.items);
            const op = shape.operation;
            let operation = op;
            if (is<SelectedCall>(op)) {
                const receiver = op.self === null ? null : mapped(this.cache, scope, op.self);
                this.items.clear();
                for (let i: uint32 = 0; i < op.actuals.count; i += 1) {
                    this.items.append(mapped(this.cache, scope, types.argument(op.actuals, i)));
                }
                const actuals = types.list(this.items);
                operation = new SelectedCall(op.target, receiver, actuals);
            }
            const result = types.computation(new StaticCalculation(operation, operands, shape.domain));
            return types.calculations.answer(result) ?? result;
        }
        return assembledType(types, type, this.items, reports, site);
    }

    private descend(types: Types, context: Environment, range: TypeRange, pending: mut<List<Step>>): void {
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
        const bound = is<ConstructorType>(shape) && shape.declaration.same(context.owner) && !context.asked;
        const extra = bound ? null : singleChild(shape);
        const op = is<StaticCalculation>(shape) ? shape.operation : null;
        const actuals = is<SelectedCall>(op) ? op.actuals : noArguments;
        if (parts !== null || extra !== null) {
            const range = parts ?? noArguments;
            const work = range.count + actuals.count;
            if (!reports.admitWork(chargeSubstitution, extra === null ? work : work + 1, site)) {
                return false;
            }
            appendRow<Step>(pending, new Rebuild(target, range));
            if (extra !== null) {
                appendRow<Step>(pending, new Visit(context, extra));
            }
            this.descend(types, context, actuals, pending);
            this.descend(types, context, range, pending);
            return true;
        }
        let image = type;
        if (is<SelfType>(shape) && context.self !== null && shape.owner.same(context.owner)) {
            image = context.self;
        } else if (
            is<Variable>(shape) &&
            !context.local &&
            shape.declaration.same(context.owner) &&
            shape.asked === context.asked &&
            shape.position < context.count
        ) {
            image = types.substitutionArgument(context, shape.position);
        }
        this.cache.insert(context.scope, type.position, image.position);
        return true;
    }

    project(
        this: mut<Substitutions>,
        types: mut<Types>,
        environment: Environment,
        template: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const key = environment.scope;
        if (!reports.admitWork(chargeSubstitution, 1, site)) {
            return null;
        }
        const previous = this.cache.lookup(key, template.position);
        if (previous !== null) {
            return new Id<TypeRow>(previous);
        }
        let keep: uint32 | null = null;
        let pending = createList<Step>();
        appendRow<Step>(pending, new Visit(environment, template));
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
                this.cache.insert(step.target.context.scope, step.target.type.position, result.position);
            } else if (is<Rebuild>(step)) {
                if (is<Application>(types.at(step.target.type).shape)) {
                    if (!this.expand(types, step.target, pending, reports, site)) {
                        return null;
                    }
                    continue;
                }
                const rebuilt = this.rebuild(types, step, reports, site);
                if (rebuilt === null) {
                    return null;
                }
                const contract = types.at(step.target.type).contract;
                const result =
                    contract === null
                        ? rebuilt
                        : types.qualify(rebuilt, contract.sends, contract.shares, contract.once);
                // Enclosing images can depend on field positions not yet available to a callable.
                if (
                    keep === null &&
                    is<Signature>(types.at(result).shape) &&
                    types.resultBinding(result).needsProjection()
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
