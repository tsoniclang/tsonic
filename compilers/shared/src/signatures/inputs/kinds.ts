import { Omitted } from "../../types/relations/substitution.js";
import { isStaticLiteral } from "./static.js";
import type { Annotations } from "./type-syntax.js";
import {
    Assumption,
    StaticInput as StaticDomain,
    ConditionInput,
    ConstructorInput,
    ValueInput,
    type Domain,
} from "../../types/formation/bounds.js";
import { type TypeId, type TypeRow, Together, Variable } from "../../types/rows/type-rows.js";
import { IdList } from "../../base/identity/list.js";
import { is, Error, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import {
    Entry,
    UnionType,
    IntersectionType,
    GroupedType,
    TypeApplication,
    TypeParameter,
} from "../../syntax/nodes/type-syntax.js";
import { type StaticAtom, staticIntegerArgument, typeNameRole } from "../../syntax/tokens/leaves.js";
import { Identifier } from "../../syntax/nodes/production.js";
import {
    boundAt,
    boundCount,
    entriesOf,
    nextBinder,
    requiredCount,
    requiredOf,
    writtenCount,
} from "../../names/bindings/arguments.js";
import { Conjunct, typeParameterCount, typeParameters, headOf } from "../../names/bindings/inputs.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { routineRequirement } from "../../syntax/tokens/declaration-roles.js";
import { StaticInput, TypeBinder } from "../../names/declarations/symbol.js";
import { issueKIND01, issueKIND02 } from "../../diagnostics/codes.js";
import { Id } from "../../base/identity/id.js";
import { chargeHeaders, chargeLiteral } from "../../diagnostics/dimensions.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { kindVariable } from "../../types/domains/domains.js";
import { appendRow, createList, popRow, rowCount, type List } from "../../platform/list.js";
import { type DeclarationId, definitionName } from "../../names/declarations/declaration.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import { Literal, positiveWord, readLiteral } from "../../types/domains/literals.js";

// Stop at atoms. Kind syntax in an atom's arguments belongs to that atom.
function mixedKind(bindings: Bindings, root: NodeId): NodeId | null {
    const syntax = bindings.syntax();
    const end = syntax.subtreeEnd(root);
    let next = root.position;
    let mixed = false;
    while (next < end) {
        const site = new Id<Node>(next);
        const data = syntax.production(site);
        if (is<IntersectionType | UnionType | GroupedType>(data)) {
            mixed = mixed || !is<GroupedType>(data);
            next += 1;
        } else {
            if (mixed) {
                const role = bindings.coreType(headOf(syntax, site));
                if (
                    role !== null &&
                    (role.isWhere() || role.isCondition() || role.isConstructorBound() || role.isComptimeOperation())
                ) {
                    return site;
                }
            }
            next = syntax.subtreeEnd(site);
        }
    }
    return null;
}

function readArity(bindings: Bindings, bound: NodeId, reports: mut<Reports>): uint32 {
    const syntax = bindings.syntax();
    const head = headOf(syntax, bound);
    const binding = bindings.coreType(head);
    if (binding === null) {
        return 0;
    }
    if (binding.isConstructorBound() && syntax.childCount(bound) >= 2) {
        const argument = syntax.child(bound, 1);
        const literal = syntax.production(argument);
        if (is<StaticAtom>(literal) && literal.same(staticIntegerArgument)) {
            const span = syntax.span(argument);
            if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) {
                return 0;
            }
            let value = new Literal(false);
            if (readLiteral(value, syntax.fileOf(argument).parsed.unit().text(), span.start(), span.end())) {
                const arity = positiveWord(value);
                if (arity !== null) {
                    return arity;
                }
            }
        }
    }
    reports.report(Finding.plain(issueKIND01, syntax.span(bound), null));
    return 0;
}

// Each explicit binder has already received a parameter before its domain
// is read. A labelled entry's tuple ordinal is not its declaration position.
function reserved(annotations: Annotations, binder: NodeId): TypeId {
    const parameter = annotations.get(binder);
    if (parameter === null) {
        throw new Error("Missing reserved type parameter");
    }
    return parameter;
}

class DeclarationInputs {
    readonly bindings: borrow<Bindings, bindings>;
    readonly annotations: borrow<Annotations, annotations>;
    readonly owner: DeclarationId;
    next: uint32;

    constructor(bindings: Bindings, annotations: Annotations, owner: DeclarationId, next: uint32) {
        this.bindings = bindings;
        this.annotations = annotations;
        this.owner = owner;
        this.next = next;
    }
}

function ungrouped(syntax: Syntax, written: NodeId): NodeId {
    let site = written;
    while (is<GroupedType>(syntax.production(site))) {
        site = syntax.child(site, 0);
    }
    return site;
}

export function declareBound(
    syntax: Syntax,
    types: Types,
    facts: mut<List<Assumption>>,
    fact: Assumption,
    reports: mut<Reports>,
): boolean {
    let pending = createList<Assumption>();
    appendRow(pending, fact);
    while (rowCount(pending) !== 0) {
        const part: Assumption = popRow(pending);
        const shape = types.at(part.predicate).shape;
        if (!is<Together>(shape)) {
            appendRow(facts, part);
            continue;
        }
        const terms = shape.terms;
        if (!reports.admitWork(chargeHeaders, terms.count, syntax.span(part.site))) {
            return false;
        }
        const root = ungrouped(syntax, part.site);
        const data = syntax.production(root);
        for (let end = terms.count; end > 0; end -= 1) {
            const site = is<IntersectionType>(data) ? syntax.child(root, end - 1) : part.site;
            appendRow(pending, new Assumption(types.argument(terms, end - 1), site));
        }
    }
    return true;
}

// A requirement constrains just the result formal of its binary slot.
export function binaryResult(bindings: Bindings, id: DeclarationId, types: mut<Types>): void {
    const group = bindings.operatorMethod(id);
    if (group === null || group.slot.operation === null) {
        return;
    }
    const syntax = bindings.syntax();
    const method = bindings.definition(id);
    const routine = syntax.production(method);
    const owner = bindings.parent(id);
    if (
        owner === null ||
        !is<Routine>(routine) ||
        !routine.modifiers.role.same(routineRequirement) ||
        routine.result === null
    ) {
        return;
    }
    const result = ungrouped(syntax, routine.result.of(method));
    const binder = bindings.sourceType(result);
    if (is<TypeBinder>(binder) && binder.declaration.owner.same(owner)) {
        types.layouts.declareLoanless(owner, binder.position);
    }
}

export function omissions(syntax: Syntax, owner: DeclarationId): Omitted {
    const source = syntax.definition(owner.position);
    return new Omitted(
        owner,
        typeParameterCount(syntax, source),
        requiredCount(syntax, source),
        syntax.span(definitionName(syntax, source)),
    );
}

// The arguments of a type parameter for a type constructor, as in `F<X>`.
export class ConstructorUse implements ImplicitlyCopyable {
    readonly target: NodeId;
    readonly binder: NodeId;
    readonly parameter: Variable;

    constructor(target: NodeId, binder: NodeId, parameter: Variable) {
        this.target = target;
        this.binder = binder;
        this.parameter = parameter;
    }
}

// The arguments that a use writes, or the default of one parameter.
export class Application implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly target: NodeId;
    // The parameter whose default is the target.
    private readonly slot: uint32 | null;

    constructor(owner: DeclarationId, target: NodeId, slot: uint32 | null) {
        this.owner = owner;
        this.target = target;
        this.slot = slot;
    }

    // The arguments that are written here, from the first to before the last.
    use(): boolean {
        return this.slot === null;
    }
    first(): uint32 {
        return this.slot ?? 0;
    }
    last(syntax: Syntax): uint32 {
        return this.slot === null ? writtenCount(syntax, this.target) : this.slot + 1;
    }
    site(syntax: Syntax, slot: uint32): NodeId {
        return this.slot === null ? syntax.child(this.target, slot + 1) : this.target;
    }
}

export class Kinds {
    applications: List<Application | ConstructorUse>;
    private nextShape: uint32;
    private values: PairIndex;
    private conditions: PairIndex;
    private quantities: PairIndex;
    private constructors: PairIndex;
    private predicates: PairIndex;
    private declarations: PairIndex;
    private restricted: PairIndex;
    private requests: PairIndex;
    private statics: PairIndex;
    private roles: PairIndex;

    constructor() {
        this.applications = createList<Application | ConstructorUse>();
        this.nextShape = 1;
        this.values = new PairIndex();
        this.conditions = new PairIndex();
        this.quantities = new PairIndex();
        this.constructors = new PairIndex();
        this.predicates = new PairIndex();
        this.declarations = new PairIndex();
        this.restricted = new PairIndex();
        this.requests = new PairIndex();
        this.statics = new PairIndex();
        this.roles = new PairIndex();
    }

    // The overload key contains the full tree of input kinds, without local names
    // or particular constraints. Identical entry shapes share the same prefix.
    private signature(this: mut<Kinds>, types: Types, prefix: uint32, input: Domain): uint32 {
        let prior: uint32 | null;
        if (is<ConstructorInput>(input)) {
            let tuple: uint32 = 0;
            for (let i: uint32 = 0; i < input.entries.count; i += 1) {
                const variable = types.variable(types.argument(input.entries, i));
                const entry = this.domain(types, variable);
                tuple = this.signature(types, tuple, entry);
            }
            prior = is<ConditionInput>(input.result)
                ? this.predicates.insert(prefix, tuple, this.nextShape)
                : this.constructors.insert(prefix, tuple, this.nextShape);
        } else if (is<StaticDomain>(input)) {
            prior = this.quantities.insert(prefix, input.domain.position, this.nextShape);
        } else if (is<ConditionInput>(input)) {
            prior = this.conditions.insert(prefix, 0, this.nextShape);
        } else {
            prior = this.values.insert(prefix, 0, this.nextShape);
        }
        if (prior !== null) {
            return prior;
        }
        const next = this.nextShape;
        this.nextShape += 1;
        return next;
    }

    private constructorDomain(
        types: mut<Types>,
        inputs: mut<DeclarationInputs>,
        binder: NodeId,
        bound: NodeId,
        reports: mut<Reports>,
    ): ConstructorInput | null {
        const syntax = inputs.bindings.syntax();
        const count = syntax.childCount(bound);
        if ((count !== 2 && count !== 3) || (count === 3 && isStaticLiteral(syntax, syntax.child(bound, 2)))) {
            reports.report(Finding.plain(issueKIND01, syntax.span(bound), null));
            return null;
        }
        const list = entriesOf(syntax, binder);
        let entries = new IdList<TypeRow>();
        if (list === null) {
            const arity = readArity(inputs.bindings, bound, reports);
            if (arity === 0 || !reports.admitWork(chargeHeaders, arity, syntax.span(bound))) {
                return null;
            }
            for (let i: uint32 = 0; i < arity; i += 1) {
                entries.append(types.parameter(inputs.owner, inputs.next));
                inputs.next += 1;
            }
        } else {
            let specified = false;
            for (let i: uint32 = 0; i < syntax.childCount(list); i += 1) {
                const entry = syntax.child(list, i);
                const data = syntax.production(entry);
                if (!is<Entry>(data)) {
                    throw new Error("Missing constructor entry");
                }
                if (data.label !== null || !inputs.bindings.hole(data.domain.of(entry))) {
                    specified = true;
                }
                entries.append(reserved(inputs.annotations, entry));
            }
            if (!specified) {
                reports.report(Finding.plain(issueKIND01, syntax.span(list), null));
                return null;
            }
        }
        const role = count === 3 ? inputs.bindings.coreType(syntax.child(bound, 2)) : null;
        const result: ConditionInput | ValueInput =
            role !== null && role.isCondition() ? new ConditionInput() : new ValueInput();
        return new ConstructorInput(types.list(entries), result, null);
    }

    private register(
        this: mut<Kinds>,
        types: mut<Types>,
        inputs: mut<DeclarationInputs>,
        binder: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = inputs.bindings.syntax();
        const count = boundCount(syntax, binder);
        let kind: NodeId | null = null;
        let ordinary: uint32 = 0;
        for (let i: uint32 = 0; i < count; i += 1) {
            const root = boundAt(syntax, binder, i);
            const end = syntax.subtreeEnd(root);
            for (let next = root.position; next < end;) {
                const atom = new Conjunct(syntax, next).atom;
                next = syntax.subtreeEnd(atom);
                const role = inputs.bindings.coreType(headOf(syntax, atom));
                if (role !== null && role.isWhere()) {
                    if (!is<TypeParameter>(syntax.production(binder)) || syntax.childCount(atom) < 2) {
                        return reports.report(Finding.plain(issueKIND01, syntax.span(atom), null));
                    }
                    types.calculations.checks.append(atom);
                    continue;
                }
                const mixed = mixedKind(inputs.bindings, atom);
                if (mixed !== null) {
                    this.roles.insert(binder.position, 2, 0);
                    return reports.report(Finding.plain(issueKIND01, syntax.span(mixed), null));
                }
                ordinary += 1;
                if (role !== null && (role.isCondition() || role.isConstructorBound() || role.isComptimeOperation())) {
                    kind = atom;
                }
            }
        }
        if (kind === null) {
            return !reports.stopped();
        }
        this.roles.insert(binder.position, 2, 0);
        const head = headOf(syntax, kind);
        const role = inputs.bindings.coreType(head);
        if (role === null || ordinary !== 1 || (role.isCondition() && !head.same(kind))) {
            return reports.report(Finding.plain(issueKIND01, syntax.span(kind), null));
        }
        if (role.isComptimeOperation()) {
            return !reports.stopped();
        }
        const slot = types.variable(reserved(inputs.annotations, binder)).position;
        if (role.isCondition()) {
            types.bounds.declareDomain(inputs.owner, slot, new ConditionInput());
        } else {
            const input = this.constructorDomain(types, inputs, binder, kind, reports);
            if (input !== null) {
                types.bounds.declareDomain(inputs.owner, slot, input);
            }
        }
        return !reports.stopped();
    }

    declare(
        this: mut<Kinds>,
        bindings: Bindings,
        types: mut<Types>,
        owner: DeclarationId,
        annotations: Annotations,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const parameters = typeParameters(syntax, bindings.definition(owner));
        if (parameters === null) {
            return true;
        }
        // All named entries have been assigned positions. Anonymous entries
        // start outside that range, including nested typefn<N> occurrences.
        const end = syntax.subtreeEnd(parameters);
        let inputs = new DeclarationInputs(bindings, annotations, owner, end - parameters.position);
        let next = parameters.position;
        while (next < end) {
            const binder = nextBinder(syntax, parameters, next);
            if (binder === null) {
                break;
            }
            next = binder.position + 1;
            if (is<TypeParameter>(syntax.production(binder)) && boundCount(syntax, binder) !== 0) {
                this.restricted.insert(owner.position, 0, 0);
            }
            if (!this.register(types, inputs, binder, reports)) {
                return false;
            }
        }
        return true;
    }

    finish(this: mut<Kinds>, types: Types, owner: DeclarationId, count: uint32): void {
        let shape: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const input = types.bounds.domain(owner, position);
            shape = this.signature(types, shape, input);
        }
        this.declarations.insert(owner.position, 0, shape);
    }

    domain(types: Types, parameter: Variable): Domain {
        return types.bounds.domain(parameter.declaration, parameter.position);
    }

    shape(owner: DeclarationId): uint32 {
        return this.declarations.lookup(owner.position, 0) ?? 0;
    }

    expect(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        target: NodeId,
        owner: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        if (this.restricted.lookup(owner.position, 0) === null) {
            return true;
        }
        const parameters = typeParameters(syntax, syntax.definition(owner.position));
        if (parameters === null) {
            throw new Error("Missing kind parameters");
        }
        const count = writtenCount(syntax, target);
        // A bare constructor offers its parameters to the consumer. Only a value
        // type with a complete set of defaults is an application without arguments.
        if (count === 0 && (this.binder(target) !== null || requiredOf(syntax, parameters) !== 0)) {
            return true;
        }
        if (count > syntax.childCount(parameters)) {
            return true;
        }
        const before = reports.findingCount();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const input = types.bounds.domain(owner, slot);
            const site = syntax.child(target, slot + 1);
            const binder = syntax.child(parameters, slot);
            if (!this.require(syntax, input, site, binder, reports)) {
                return false;
            }
        }
        if (before === reports.findingCount()) {
            appendRow<Application | ConstructorUse>(this.applications, new Application(owner, target, null));
        }
        return true;
    }

    private require(
        this: mut<Kinds>,
        syntax: Syntax,
        input: Domain,
        written: NodeId,
        binder: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const site = ungrouped(syntax, written);
        if (is<ConditionInput>(input)) {
            this.expectCondition(syntax, site);
        } else if (is<StaticDomain>(input)) {
            this.statics.insert(site.position, 0, binder.position);
        } else if (is<ConstructorInput>(input)) {
            const form = syntax.production(site);
            if (is<TypeApplication>(form) || (is<Identifier>(form) && form.role.same(typeNameRole))) {
                this.requests.insert(site.position, 0, binder.position);
            } else {
                return reports.report(
                    Finding.difference(issueKIND02, syntax.span(site), syntax.span(binder), input.entries.count, 0),
                );
            }
        }
        return true;
    }

    // The default of a parameter stands where an argument for it can stand.
    expectDefault(this: mut<Kinds>, bindings: Bindings, types: Types, binder: NodeId, application: Application): void {
        const syntax = bindings.syntax();
        const input = types.bounds.domain(application.owner, application.first());
        let site = application.target;
        while (is<GroupedType>(syntax.production(site))) {
            site = syntax.child(site, 0);
        }
        if (is<ConditionInput>(input)) {
            this.expectCondition(syntax, site);
        } else if (is<StaticDomain>(input)) {
            this.statics.insert(site.position, 0, binder.position);
        } else if (is<ConstructorInput>(input)) {
            this.requests.insert(site.position, 0, binder.position);
        }
        if (this.restricted.lookup(application.owner.position, 0) !== null) {
            appendRow<Application | ConstructorUse>(this.applications, application);
        }
    }

    // Grouping, conjunction and choice preserve a requested condition role.
    // Arguments of an atom retain their own declared roles.
    expectCondition(this: mut<Kinds>, syntax: Syntax, root: NodeId): void {
        let next = root.position;
        const end = syntax.subtreeEnd(root);
        while (next < end) {
            const node = new Id<Node>(next);
            this.roles.insert(next, 0, 0);
            const item = syntax.production(node);
            next = is<GroupedType | UnionType | IntersectionType>(item) ? next + 1 : syntax.subtreeEnd(node);
        }
    }

    qualify(this: mut<Kinds>, syntax: Syntax, root: NodeId): void {
        for (let i: uint32 = 1; i < syntax.childCount(root); i += 1) {
            this.roles.insert(syntax.child(root, i).position, 1, 0);
        }
    }

    qualifier(node: NodeId): boolean {
        return this.roles.lookup(node.position, 1) !== null;
    }

    declaresKind(binder: NodeId): boolean {
        return this.roles.lookup(binder.position, 2) !== null;
    }

    condition(node: NodeId): boolean {
        return this.roles.lookup(node.position, 0) !== null;
    }

    staticBinder(node: NodeId): StaticInput | null {
        const index = this.statics.lookup(node.position, 0);
        return index === null ? null : new StaticInput(new Id<Node>(index));
    }

    binder(node: NodeId): NodeId | null {
        const index = this.requests.lookup(node.position, 0);
        return index === null ? null : new Id<Node>(index);
    }

    // `F<X>`. In a text of `code` the name `F` stands for a class. False if no finding is taken any more.
    apply(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        use: ConstructorUse,
        constructor: TypeId,
        reports: mut<Reports>,
    ): boolean {
        if (!types.kind(constructor).same(kindVariable)) {
            return (
                types.constructorArity(constructor) === 0 ||
                this.expect(syntax, types, use.target, types.constructorInfo(constructor).declaration, reports)
            );
        }
        const input = this.domain(types, use.parameter);
        if (!is<ConstructorInput>(input)) {
            return true;
        }
        const before = reports.findingCount();
        const list = entriesOf(syntax, use.binder);
        if (list === null || writtenCount(syntax, use.target) !== input.entries.count) {
            appendRow<Application | ConstructorUse>(this.applications, use);
            return true;
        }
        for (let slot: uint32 = 0; slot < input.entries.count; slot += 1) {
            const variable = types.variable(types.argument(input.entries, slot));
            const domain = this.domain(types, variable);
            const site = syntax.child(use.target, slot + 1);
            const binder = syntax.child(list, slot);
            if (!this.require(syntax, domain, site, binder, reports)) {
                return false;
            }
        }
        if (before === reports.findingCount()) {
            appendRow<Application | ConstructorUse>(this.applications, use);
        }
        return true;
    }
}
