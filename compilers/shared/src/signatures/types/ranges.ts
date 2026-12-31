import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { Assumption, ConditionInput } from "../../types/formation/bounds.js";
import { Equation } from "../../types/formation/equations.js";
import { parameters as inputRange, headOf, typeParameterCount } from "../../names/bindings/inputs.js";
import { refinement } from "../inputs/inputs.js";
import { ScalarSet } from "../../types/builtins/open-numbers.js";
import { fit } from "../../types/formation/static.js";
import { move, is, type mut, type uint32, type ImplicitlyCopyable, Error } from "../../platform/core.js";
import { WrittenRange, Preparation, Requests, argumentRole, localRole } from "./requests.js";
import { NamedTypes } from "./named-types.js";
import { isStaticLiteral, staticLiteral } from "../inputs/static.js";
import {
    sequenceRecordField,
    contractInterface,
    sequenceConstructorTarget,
    sequenceTypeArguments,
} from "../../syntax/tokens/declaration-roles.js";
import {
    ConditionalType,
    Inferred,
    TypeApplication,
    TypeSequence,
    ArrayType,
    GroupedType,
    UnionType,
    IntersectionType,
    FunctionType,
} from "../../syntax/nodes/type-syntax.js";
import {
    type Primitive,
    type StaticAtom,
    openExtent,
    staticMagnitude,
    bindingNameRole,
    memberNameRole,
    receiverNameRole,
    typeHeadName,
    typeNameRole,
    primitiveSelfType,
    primitiveVoidType,
} from "../../syntax/tokens/leaves.js";
import { Identifier, type Production } from "../../syntax/nodes/production.js";
import { IdList } from "../../base/identity/list.js";
import {
    sameTypeId,
    BaseSet,
    Capability,
    Claim,
    Equal,
    Fields,
    Together,
    Either,
    type TypeRange,
    type TypeId,
    type TypeList,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import {
    type TypeBinder,
    typeSource,
    extentInput,
    Family,
    type BinderValue,
    type ClassValue,
} from "../../names/declarations/symbol.js";
import { kindVariable, kindNominal, kindRecord, kindInterface, kindCallable } from "../../types/domains/domains.js";
import { Id } from "../../base/identity/id.js";
import { issueKIND01, issueSIG03, issueKIND03, issueSIG09, issueSIG07 } from "../../diagnostics/codes.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { NodeId, Node } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds, omissions } from "../inputs/kinds.js";
import {
    inputPosition,
    lentPosition,
    storagePosition,
    type ValuePosition,
} from "../../types/relations/requirements.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations, TypeReader, staticRequirement } from "../inputs/type-syntax.js";
import { beside, nameId, type DeclarationId } from "../../names/declarations/declaration.js";
import { CaseTest, Local, Uninitialized } from "../../syntax/nodes/statement.js";
import { Arrow, Call } from "../../syntax/nodes/expression.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { bodyOf } from "../../names/bindings/locals.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { ArrowInputs } from "./computed.js";
import { Parameter, TypeAlias, Routine, Contract as Aggregate } from "../../syntax/nodes/declaration.js";

// A name, a field of a record type or a number that only its parent reads. It is no type of its own.
function partOnly(kind: Production): boolean {
    if (is<Identifier>(kind)) {
        return (
            kind.role.same(bindingNameRole) ||
            kind.role.same(receiverNameRole) ||
            kind.role.same(memberNameRole) ||
            kind.role.same(typeHeadName)
        );
    }
    if (is<TypeSequence>(kind)) {
        return kind.role.same(sequenceRecordField);
    }
    return is<StaticAtom>(kind) && (kind.same(staticMagnitude) || kind.same(openExtent));
}

// The type that a local or a new array has in the source.
function writtenType(syntax: Syntax, node: NodeId, self: TypeId | null): WrittenRange | null {
    const form = syntax.production(node);
    if (is<ArrayType>(form)) {
        return WrittenRange.argument(syntax, node, self, false, true);
    }
    const annotation = is<Uninitialized>(form)
        ? form.annotation.of(node)
        : is<Local>(form) && form.annotation !== null
          ? form.annotation.of(node)
          : is<CaseTest>(form)
            ? form.type.of(node)
            : null;
    return annotation === null
        ? null
        : new WrittenRange(annotation.position, syntax.subtreeEnd(annotation), self, null, localRole);
}

function initial(types: mut<Types>, id: DeclarationId, count: uint32): TypeList {
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        inputs.append(types.parameter(id, i));
    }
    return move(inputs);
}

function choice(types: mut<Types>, owner: DeclarationId, inputs: TypeList): TypeId {
    const domain = types.list(inputs);
    const head = types.equation(owner, domain);
    return types.application(head, inputs);
}

export function reserveAlias(
    bindings: Bindings,
    owner: DeclarationId,
    types: mut<Types>,
    annotations: mut<Annotations>,
): void {
    const syntax = bindings.syntax();
    const definition = bindings.definition(owner);
    const alias = syntax.production(definition);
    if (is<TypeAlias>(alias) && is<ConditionalType>(syntax.production(alias.target.of(definition)))) {
        const inputs = initial(types, owner, typeParameterCount(syntax, definition));
        annotations.assign(definition, choice(types, owner, inputs));
    }
}

class Arm implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly application: TypeId;
    readonly captures: TypeRange;
    readonly width: uint32;

    constructor(node: NodeId, application: TypeId, captures: TypeRange, width: uint32) {
        this.node = node;
        this.application = application;
        this.captures = captures;
        this.width = width;
    }
}

class Choices {
    private rows: List<Arm>;
    private boundaries: PairIndex;
    private next: uint32;
    private owner: DeclarationId;

    constructor(owner: DeclarationId, width: uint32) {
        this.rows = createList<Arm>();
        this.boundaries = new PairIndex();
        this.next = width;
        this.owner = owner;
    }

    private capture(
        this: mut<Choices>,
        syntax: Syntax,
        condition: NodeId,
        types: mut<Types>,
        annotations: mut<Annotations>,
        kinds: mut<Kinds>,
    ): TypeRange {
        let captures = new IdList<TypeRow>();
        let known = new PairIndex();
        kinds.expectCondition(syntax, condition);
        for (let i = condition.position; i < syntax.subtreeEnd(condition); i += 1) {
            const site = new Id<Node>(i);
            const data = syntax.production(site);
            if (is<Inferred>(data)) {
                const name = data.name.of(site);
                const previous = known.insert(nameId(syntax, name).position, 0, this.next);
                const variable = types.parameter(this.owner, previous ?? this.next);
                if (previous === null) {
                    captures.append(variable);
                    this.next += 1;
                }
                annotations.assign(name, variable);
                annotations.assign(site, kinds.condition(site) ? types.predicate(new Equal(variable)) : variable);
                if (data.restriction !== null) {
                    kinds.expectCondition(syntax, data.restriction.of(site));
                }
            }
        }
        return types.list(captures);
    }

    prepare(
        this: mut<Choices>,
        syntax: Syntax,
        root: NodeId,
        types: mut<Types>,
        annotations: mut<Annotations>,
        kinds: mut<Kinds>,
    ): void {
        const definition = syntax.definition(this.owner.position);
        let visible = initial(types, this.owner, typeParameterCount(syntax, definition));
        for (let i = root.position; i < syntax.subtreeEnd(root); i += 1) {
            const site = new Id<Node>(i);
            const data = syntax.production(site);
            const yes = this.boundaries.lookup(i, 0);
            if (yes !== null) {
                const captures: TypeRange = rowAt(this.rows, yes).captures;
                for (let j: uint32 = 0; j < captures.count; j += 1) {
                    visible.append(types.argument(captures, j));
                }
            }
            const no = this.boundaries.lookup(i, 1);
            if (no !== null) {
                visible.truncate(rowAt(this.rows, no).width);
            }
            if (!is<ConditionalType>(data)) {
                continue;
            }
            const prior = no === null ? null : rowAt(this.rows, no).application;
            const reserved = site.same(root) ? annotations.get(definition) : prior;
            const application = reserved ?? choice(types, this.owner, visible);
            const captures = this.capture(syntax, data.condition.of(site), types, annotations, kinds);
            const next = rowCount(this.rows);
            this.boundaries.insert(data.yes.of(site).position, 0, next);
            this.boundaries.insert(data.no.of(site).position, 1, next);
            appendRow(this.rows, new Arm(site, application, captures, visible.count()));
            annotations.assign(site, application);
        }
    }

    finish(
        syntax: Syntax,
        types: mut<Types>,
        annotations: Annotations,
        substitutions: mut<Substitutions>,
        reports: mut<Reports>,
    ): boolean {
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            const arm: Arm = rowAt(this.rows, i);
            const site = arm.node;
            const data = syntax.production(site);
            if (!is<ConditionalType>(data)) {
                throw new Error("Expected conditional type");
            }
            const test = data.condition.of(site);
            const subject = annotations.get(data.subject.of(site));
            const predicate = annotations.get(test);
            const result = annotations.get(data.yes.of(site));
            if (subject === null || predicate === null || result === null) {
                return false;
            }
            const head = types.applicationHead(arm.application);
            const applied = substitutions.relative(types, subject, predicate, syntax.span(test), reports);
            if (applied === null) {
                return false;
            }
            types.equations.append(head, new Equation(subject, applied, arm.captures, result, site));
            const no = data.no.of(site);
            if (!is<ConditionalType>(syntax.production(no))) {
                const fallback = annotations.get(no);
                if (fallback === null) {
                    return false;
                }
                types.equations.finish(head, fallback);
            }
            for (let j = test.position; j < syntax.subtreeEnd(test); j += 1) {
                const node = new Id<Node>(j);
                const pattern = syntax.production(node);
                if (is<Inferred>(pattern) && pattern.restriction !== null) {
                    const entry = annotations.get(pattern.name.of(node));
                    const bound = pattern.restriction.of(node);
                    const condition = annotations.get(bound);
                    if (entry === null || condition === null) {
                        return false;
                    }
                    const required = substitutions.relative(types, entry, condition, syntax.span(bound), reports);
                    if (required === null) {
                        return false;
                    }
                    types.bounds.assume(entry, new Assumption(required, bound));
                }
            }
        }
        return true;
    }
}

// A prepared annotation uses the same type and kind rules in a signature and in a body.
export class Ranges {
    private annotations: mut<Annotations, annotations>;
    private substitutions: mut<Substitutions, substitutions>;
    private kinds: mut<Kinds, kinds>;
    private items: mut<TypeList, items>;
    private requests: mut<Requests, requests>;

    constructor(
        annotations: mut<Annotations>,
        substitutions: mut<Substitutions>,
        kinds: mut<Kinds>,
        items: mut<TypeList>,
        requests: mut<Requests>,
    ) {
        this.requests = requests;
        this.annotations = annotations;
        this.substitutions = substitutions;
        this.kinds = kinds;
        this.items = items;
    }

    private translate(
        this: mut<Ranges>,
        bindings: Bindings,
        node: NodeId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        let reader = new TypeReader(bindings, this.annotations, this.items, this.substitutions.requirements());
        return reader.resolve(node, types, reports);
    }

    private named(
        this: mut<Ranges>,
        bindings: Bindings,
        types: mut<Types>,
        node: NodeId,
        direct: NodeId | null,
        reports: mut<Reports>,
    ): TypeId | null {
        let names = new NamedTypes(bindings, this.annotations, this.kinds, this.substitutions, this.items);
        return names.named(node, types, direct !== null && direct.same(node), reports);
    }

    private position(site: NodeId, local: boolean): ValuePosition {
        if (!local) {
            return inputPosition;
        }
        return this.annotations.loans.access(site).value() ? storagePosition : lentPosition;
    }

    private condition(
        this: mut<Ranges>,
        bindings: Bindings,
        node: NodeId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = bindings.syntax();
        const data = syntax.production(node);
        if (is<GroupedType>(data)) {
            return this.annotations.get(data.inner.of(node));
        }
        if (is<UnionType | IntersectionType>(data)) {
            let items = new IdList<TypeRow>();
            for (let i: uint32 = 0; i < syntax.childCount(node); i += 1) {
                const item = this.annotations.get(syntax.child(node, i));
                if (item === null) {
                    return null;
                }
                items.append(item);
            }
            const terms = types.list(items);
            return is<UnionType>(data) ? types.predicate(new Either(terms)) : types.predicate(new Together(terms));
        }
        const head = headOf(syntax, node);
        const role = bindings.coreType(head);
        if (role !== null && role.isBase()) {
            const subject = syntax.childCount(node) === 2 ? this.annotations.get(syntax.child(node, 1)) : null;
            if (subject === null) {
                reports.report(Finding.plain(issueKIND01, syntax.span(node), null));
                return null;
            }
            let members = new IdList<TypeRow>();
            for (let i: uint32 = 0; i < types.memberCount(subject); i += 1) {
                const member = types.member(subject, i);
                if (ScalarSet.member(types.kind(member)) === null) {
                    reports.report(Finding.plain(issueKIND01, syntax.span(syntax.child(node, 1)), null));
                    return null;
                }
                members.append(member);
            }
            const range = types.list(members);
            return types.predicate(new BaseSet(range));
        }
        if (role !== null && role.isCapability() && head.same(node)) {
            return types.predicate(new Capability(role));
        }
        const source = bindings.sourceType(head);
        if (source !== null) {
            const target = typeSource(source);
            const declaration = syntax.production(target.site);
            if (is<Aggregate>(declaration) && declaration.role.same(contractInterface)) {
                let args = new IdList<TypeRow>();
                for (let i: uint32 = 1; i < syntax.childCount(node); i += 1) {
                    const item = this.annotations.get(syntax.child(node, i));
                    if (item === null) {
                        return null;
                    }
                    args.append(item);
                }
                const inputs = omissions(syntax, target.owner);
                const at = syntax.span(node);
                if (args.count() > inputs.count) {
                    reports.report(Finding.difference(issueSIG03, at, inputs.declared, inputs.count, args.count()));
                    return null;
                }
                if (!this.substitutions.complete(types, inputs, args, reports, at)) {
                    return null;
                }
                const claim = types.nominal(target.owner, args, kindInterface);
                return types.predicate(new Claim(claim));
            }
        }
        const type = is<Identifier | TypeApplication>(data)
            ? this.named(bindings, types, node, null, reports)
            : this.translate(bindings, node, types, reports);
        if (type === null || types.condition(type)) {
            return type;
        }
        if (types.staticDomain(type) !== null || types.constructorArity(type) !== 0) {
            reports.report(Finding.plain(issueKIND01, syntax.span(node), null));
            return null;
        }
        if (types.kind(type).same(kindRecord)) {
            return types.predicate(new Fields(type));
        }
        if (source !== null && is<TypeAlias>(syntax.production(typeSource(source).site))) {
            if (types.kind(type).same(kindInterface)) {
                return types.predicate(new Claim(type));
            }
            const count = types.memberCount(type);
            if (count > 1) {
                let choices = new IdList<TypeRow>();
                for (let i: uint32 = 0; i < count; i += 1) {
                    const member = types.member(type, i);
                    choices.append(types.predicate(new Equal(member)));
                }
                const terms = types.list(choices);
                return types.predicate(new Either(terms));
            }
        }
        return types.predicate(new Equal(type));
    }

    // A function or interface qualified solely by thread capabilities
    // can describe a stored value. Other conjunctions denote predicates.
    private valueBase(bindings: Bindings, types: Types, root: NodeId): boolean {
        const syntax = bindings.syntax();
        let base = root;
        while (is<GroupedType>(syntax.production(base))) {
            base = syntax.child(base, 0);
        }
        if (is<FunctionType>(syntax.production(base))) {
            return true;
        }
        const head = headOf(syntax, base);
        const role = bindings.coreType(head);
        if (role !== null && role.isOnce()) {
            return true;
        }
        const target = bindings.sourceType(head);
        if (target === null) {
            return false;
        }
        const source = typeSource(target);
        if (this.annotations.interfaceType(source.owner) !== null && is<Aggregate>(syntax.production(source.site))) {
            return true;
        }
        const known = this.annotations.get(source.site);
        return known !== null && (types.kind(known).same(kindInterface) || types.kind(known).same(kindCallable));
    }

    private predicateAlias(bindings: Bindings, types: Types, root: NodeId): boolean {
        const syntax = bindings.syntax();
        let next = root.position;
        const end = syntax.subtreeEnd(root);
        while (next < end) {
            const site = new Id<Node>(next);
            const data = syntax.production(site);
            if (is<UnionType | GroupedType>(data)) {
                next += 1;
                continue;
            }
            if (is<IntersectionType>(data)) {
                if (!this.valueBase(bindings, types, syntax.child(site, 0))) {
                    return true;
                }
                for (let i: uint32 = 1; i < syntax.childCount(site); i += 1) {
                    const role = bindings.coreType(syntax.child(site, i));
                    if (role === null || role.threadRequirement() === null) {
                        return true;
                    }
                }
            } else {
                const head = headOf(syntax, site);
                const core = bindings.coreType(head);
                if (core !== null && (core.isCapability() || core.isBase())) {
                    return true;
                }
                const source = bindings.sourceType(head);
                if (source !== null) {
                    const target = typeSource(source);
                    const known = this.annotations.get(target.site);
                    if (known !== null && types.condition(known)) {
                        return true;
                    }
                    const decl = syntax.production(target.site);
                    if (
                        is<Aggregate>(decl) &&
                        decl.role.same(contractInterface) &&
                        this.annotations.interfaceType(target.owner) === null
                    ) {
                        return true;
                    }
                }
            }
            next = syntax.subtreeEnd(site);
        }
        return false;
    }

    form(
        this: mut<Ranges>,
        bindings: Bindings,
        types: mut<Types>,
        written: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const start = written.root.position;
        const direct = written.direct;
        const pattern = written.pattern(syntax);
        const behind: uint32 = pattern === null ? 0 : syntax.subtreeEnd(pattern);
        for (let after = written.end; after > start; after -= 1) {
            if (pattern !== null && after === behind) {
                after = pattern.position;
            }
            const extent = bindings.beforeExtent(after);
            if (extent !== null && extent >= start) {
                after = extent + 1;
                continue;
            }
            const node = new Id<Node>(after - 1);
            const kind = syntax.production(node);
            if (
                is<ConditionalType | Inferred>(kind) ||
                bindings.originTerm(node) ||
                this.annotations.get(node) !== null
            ) {
                continue;
            }
            if (this.kinds.condition(node) && !(is<Primitive>(kind) && kind.same(primitiveSelfType))) {
                const test = this.condition(bindings, node, types, reports);
                if (reports.stopped()) {
                    return false;
                }
                if (test !== null) {
                    this.annotations.assign(node, test);
                }
                continue;
            }
            if (partOnly(kind) || this.kinds.qualifier(node)) {
                continue;
            }
            if (bindings.hole(node)) {
                this.annotations.assign(node, types.wildcard());
                continue;
            }
            const input = bindings.extentArgument(node)
                ? extentInput
                : (this.kinds.staticBinder(node) ?? bindings.staticInput(node));
            if (input !== null) {
                if (bindings.wildcardOwner(node) !== null) {
                    this.annotations.assign(node, types.wildcard());
                    continue;
                }
                const named = is<Identifier>(kind) && kind.role.same(typeNameRole);
                const target = named ? bindings.typeTarget(node) : null;
                if (named && target === null && bindings.inputSource(node) === null) {
                    continue;
                }
                const domain = this.annotations.inputDomain(types, input);
                const term =
                    domain === null
                        ? null
                        : isStaticLiteral(syntax, node)
                          ? staticLiteral(syntax, types, node, domain, reports)
                          : target !== null && is<TypeBinder>(target)
                            ? this.annotations.get(typeSource(target).site)
                            : null;
                if (reports.stopped()) {
                    return false;
                }
                if (term !== null && sameTypeId(types.staticDomain(term), domain)) {
                    this.annotations.assign(node, term);
                } else if (term !== null && types.staticDomain(term) !== null) {
                    const fitted = fit(types, term, domain, syntax.span(node), reports);
                    if (fitted !== null) {
                        this.annotations.assign(node, fitted);
                    }
                } else {
                    const related = input.binder === null ? null : syntax.span(input.binder);
                    if (!reports.report(Finding.plain(issueKIND03, syntax.span(node), related))) {
                        return false;
                    }
                }
                continue;
            }
            if (isStaticLiteral(syntax, node)) {
                if (
                    (direct === null || direct.position !== node.position) &&
                    !reports.report(Finding.plain(issueKIND03, syntax.span(node), null))
                ) {
                    return false;
                }
                continue;
            }
            if (is<Primitive>(kind) && kind.same(primitiveSelfType)) {
                if (written.self !== null) {
                    this.annotations.assign(node, written.self);
                } else if (!reports.report(Finding.plain(issueSIG09, syntax.span(node), null))) {
                    return false;
                }
                continue;
            }
            const type =
                (is<Identifier>(kind) && kind.role.same(typeNameRole)) || is<TypeApplication>(kind)
                    ? this.named(bindings, types, node, direct, reports)
                    : this.translate(bindings, node, types, reports);
            if (reports.stopped()) {
                return false;
            }
            if (type !== null) {
                this.annotations.assign(node, type);
            }
        }
        return this.check(bindings, types, written, reports);
    }

    private check(
        this: mut<Ranges>,
        bindings: Bindings,
        types: mut<Types>,
        written: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
        const role = written.role;
        const syntax = bindings.syntax();
        if (role !== null && (role.local() || role.pattern())) {
            const site = written.root;
            const type = this.annotations.get(site);
            if (type !== null && (role.local() || types.kind(type).same(kindVariable))) {
                const position = this.position(site, role.local());
                this.substitutions.requirements().value(types, type, position, reports, syntax.span(site));
                if (reports.stopped()) {
                    return false;
                }
            }
        }
        return true;
    }

    resolveRange(
        this: mut<Ranges>,
        bindings: Bindings,
        types: mut<Types>,
        written: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
        if (written.role !== null && this.requests.deferred(written.root) !== null) {
            return true;
        }
        const first = this.requests.inputs.count();
        let preparation = new Preparation(bindings, this.annotations, this.kinds);
        if (!preparation.prepare(written, types, this.requests.inputs, reports)) {
            return false;
        }
        const count = this.requests.inputs.count() - first;
        if (count === 0) {
            return this.form(bindings, types, written, reports);
        }
        this.requests.delay(written, first, count);
        return true;
    }

    // The types that an arrow writes for its inputs and its result.
    arrowTypes(
        this: mut<Ranges>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        arrow: ArrowInputs,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const self = arrow.self;
        const role = arrow.role;
        for (let slot: uint32 = 0; slot < arrow.parameters.count; slot += 1) {
            const parameter = syntax.child(arrow.node, arrow.parameters.first + slot);
            const data = syntax.production(parameter);
            if (!is<Parameter>(data)) {
                throw new Error("Expected arrow parameter");
            }
            if (
                data.annotation !== null &&
                !this.resolveRange(
                    bindings,
                    types,
                    new WrittenRange(parameter.position, syntax.subtreeEnd(parameter), self, null, role),
                    reports,
                )
            ) {
                return false;
            }
            const name = data.name.of(parameter);
            if (
                hasParts(syntax, name) &&
                !this.bodyAnnotations(
                    bindings,
                    id,
                    types,
                    new WrittenRange(name.position, syntax.subtreeEnd(name), self, null, null),
                    reports,
                )
            ) {
                return false;
            }
        }
        const result = arrow.result;
        if (result === null) {
            return true;
        }
        this.annotations.loans.authorize(bindings, result, true);
        return this.resolveRange(
            bindings,
            types,
            new WrittenRange(result.position, syntax.subtreeEnd(result), self, null, role),
            reports,
        );
    }

    // The class that a type parameter stands for in a text of `code`.
    private classBehind(types: Types, binder: NodeId): DeclarationId | null {
        const type = this.annotations.get(binder);
        if (type === null || types.kind(type).same(kindVariable) || types.constructorArity(type) === 0) {
            return null;
        }
        return types.constructorInfo(type).declaration;
    }

    private callRoles(
        this: mut<Ranges>,
        bindings: Bindings,
        types: Types,
        family: Family,
        written: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const count = syntax.childCount(written);
        const site = syntax.span(written);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (!reports.admitWork(chargeHeaders, family.count(), site)) {
                return false;
            }
            let predicate = true;
            for (let j: uint32 = 0; j < family.count(); j += 1) {
                const method = bindings.overload(family, j);
                if (i >= bindings.typeCount(method) || !is<ConditionInput>(types.bounds.domain(method, i))) {
                    predicate = false;
                    break;
                }
            }
            if (predicate) {
                this.kinds.expectCondition(syntax, syntax.child(written, i));
            }
        }
        return true;
    }

    bodyAnnotations(
        this: mut<Ranges>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        body: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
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
                if (
                    is<Family>(value) &&
                    !this.callRoles(bindings, types, value, form.typeArguments.of(target), reports)
                ) {
                    return false;
                }
                if (is<CoreDeclaration>(value) && value.isPatternOperation()) {
                    if (value.isShapeOperation()) {
                        const argumentsList = form.typeArguments.of(target);
                        if (syntax.childCount(argumentsList) === 1) {
                            this.kinds.expectCondition(syntax, syntax.child(argumentsList, 0));
                        }
                    }
                    pattern = form.typeArguments.of(target);
                }
            }
            if (is<Arrow>(form)) {
                const inputs = new ArrowInputs(
                    target,
                    form.parameters,
                    form.annotation === null ? null : form.annotation.of(target),
                    self,
                    argumentRole,
                );
                if (!this.arrowTypes(bindings, id, types, inputs, reports)) {
                    return false;
                }
                position = form.body.of(target).position - 1;
                continue;
            }
            if (is<Local>(form) && bindings.quotedConstant(target)) {
                this.annotations.authorize(bindings, target);
            }
            const written = writtenType(syntax, target, self);
            if (written !== null) {
                if (!this.resolveRange(bindings, types, written, reports)) {
                    return false;
                }
                position = written.end - 1;
                continue;
            }
            if (!is<TypeSequence>(form)) {
                continue;
            }
            if (
                !form.role.same(sequenceTypeArguments) &&
                (!form.role.same(sequenceConstructorTarget) || syntax.childCount(target) < 2)
            ) {
                continue;
            }
            if (form.role.same(sequenceConstructorTarget)) {
                const value = bindings.expressionValue(id, syntax.child(target, 0));
                const declared = is<ClassValue>(value)
                    ? value.owner
                    : is<BinderValue>(value)
                      ? this.classBehind(types, value.site)
                      : null;
                if (declared !== null && !this.kinds.expect(syntax, types, target, declared, reports)) {
                    return false;
                }
            }
            const first: uint32 = form.role.same(sequenceTypeArguments) ? 0 : 1;
            for (let slot: uint32 = first; slot < syntax.childCount(target); slot += 1) {
                const argument = syntax.child(target, slot);
                const written = WrittenRange.argument(
                    syntax,
                    argument,
                    self,
                    pattern !== null && pattern.same(target),
                    form.role.same(sequenceConstructorTarget),
                );
                if (!this.resolveRange(bindings, types, written, reports)) {
                    return false;
                }
                position = written.end - 1;
            }
        }
        return true;
    }

    // The types of the inputs and of the result. An input with a pattern has a range of its own, and its defaults are like a body.
    private inputRanges(
        this: mut<Ranges>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        whole: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const self = whole.self;
        const definition = bindings.definition(id);
        const inputs = inputRange(syntax, definition);
        let last = whole.end;
        for (let slot: uint32 = inputs === null ? 0 : inputs.count; slot > 0 && inputs !== null; slot -= 1) {
            const input = syntax.child(definition, inputs.first + slot - 1);
            const pattern = syntax.child(input, 0);
            if (!hasParts(syntax, pattern)) {
                continue;
            }
            const behind = new WrittenRange(syntax.subtreeEnd(input), last, self, null, null);
            if (behind.root.position < last && !this.resolveRange(bindings, types, behind, reports)) {
                return false;
            }
            last = input.position;
            if (
                !this.resolveRange(
                    bindings,
                    types,
                    new WrittenRange(last, syntax.subtreeEnd(input), self, null, null),
                    reports,
                )
            ) {
                return false;
            }
            const defaults = new WrittenRange(pattern.position, syntax.subtreeEnd(pattern), self, null, null);
            if (!this.bodyAnnotations(bindings, id, types, defaults, reports)) {
                return false;
            }
        }
        return (
            whole.root.position >= last ||
            this.resolveRange(bindings, types, new WrittenRange(whole.root.position, last, self, null, null), reports)
        );
    }

    // Forms every type that is written in a function or an alias. False after a finding.
    written(
        this: mut<Ranges>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        const parent = bindings.parent(id);
        const self = parent === null || beside(kind) ? null : this.annotations.get(bindings.definition(parent));
        const receiver =
            is<Routine>(kind) && kind.parameters.receiver !== null ? kind.parameters.receiver.of(definition) : null;
        const body = bodyOf(syntax, definition);
        const end = body === null ? bindings.extent(id) : body.position;
        const inputs = inputRange(syntax, definition);
        let start = end;
        if (is<TypeAlias>(kind)) {
            const target = kind.target.of(definition);
            const check = refinement(bindings, id);
            if (check !== null) {
                const base = syntax.child(target, 0);
                if (this.annotations.get(base) !== null) {
                    return true;
                }
                const range = new WrittenRange(base.position, syntax.subtreeEnd(base), self, null, null);
                if (!this.resolveRange(bindings, types, range, reports)) {
                    return false;
                }
                const scalar = this.annotations.get(base);
                if (scalar === null || ScalarSet.member(types.kind(scalar)) === null) {
                    reports.report(Finding.plain(issueKIND01, syntax.span(base), null));
                    return false;
                }
                let holes: uint32 = 0;
                for (let i: uint32 = 2; i < syntax.childCount(check); i += 1) {
                    const input = syntax.child(check, i);
                    if (bindings.hole(input)) {
                        this.annotations.assign(input, scalar);
                        holes += 1;
                    }
                }
                if (holes === 0) {
                    reports.report(Finding.plain(issueKIND03, syntax.span(check), null));
                    return false;
                }
                return true;
            }
            if (this.predicateAlias(bindings, types, target)) {
                this.kinds.expectCondition(syntax, target);
            }
            start = target.position;
        }
        if (is<Routine>(kind) && kind.result !== null) {
            const result = kind.result.of(definition);
            this.annotations.loans.authorize(bindings, result, true);
            start = result.position;
        }
        if (inputs !== null && inputs.count !== 0) {
            start = syntax.child(definition, inputs.first).position;
        }
        const marker = receiver !== null && staticRequirement(bindings, definition);
        if (receiver !== null && !marker) {
            const annotation = syntax.production(syntax.child(receiver, 1));
            if (is<Primitive>(annotation) && annotation.same(primitiveVoidType)) {
                return reports.report(Finding.plain(issueSIG07, syntax.span(syntax.child(receiver, 0)), null));
            }
            start = receiver.position;
        }
        const whole = new WrittenRange(start, end, self, null, null);
        if (is<TypeAlias>(kind)) {
            for (let i = start; i < end; i += 1) {
                if (!is<ConditionalType>(syntax.production(new Id<Node>(i)))) {
                    continue;
                }
                let width = typeParameterCount(syntax, definition);
                while (types.parameterAt(id, width) !== null) {
                    width += 1;
                }
                let choices = new Choices(id, width);
                choices.prepare(syntax, kind.target.of(definition), types, this.annotations, this.kinds);
                return (
                    this.resolveRange(bindings, types, whole, reports) &&
                    choices.finish(syntax, types, this.annotations, this.substitutions, reports)
                );
            }
        }
        if (!this.inputRanges(bindings, id, types, whole, reports)) {
            return false;
        }
        const actual = receiver === null || marker ? self : this.annotations.get(receiver);
        if (receiver !== null && parent !== null && self !== null) {
            if (actual === null) {
                return false;
            }
            if (!actual.same(self) && !restrictedReceiver(types, id, self, actual)) {
                reports.report(
                    Finding.plain(issueSIG07, syntax.span(receiver), syntax.span(bindings.nameNode(parent))),
                );
                return false;
            }
        }
        return (
            body === null ||
            this.bodyAnnotations(
                bindings,
                id,
                types,
                new WrittenRange(end + 1, bindings.extent(id), actual, null, null),
                reports,
            )
        );
    }
}

// The outer declaration stays fixed. A method parameter can stand in an argument position of that class.
function restrictedReceiver(types: Types, method: DeclarationId, self: TypeId, actual: TypeId): boolean {
    if (
        !types.kind(self).same(kindNominal) ||
        !types.kind(actual).same(kindNominal) ||
        !types.nominalOwner(self).same(types.nominalOwner(actual))
    ) {
        return false;
    }
    for (let slot: uint32 = 0; slot < types.argumentCount(self); slot += 1) {
        const term = types.argument(actual, slot);
        if (term.same(types.argument(self, slot))) {
            continue;
        }
        if (!types.kind(term).same(kindVariable) || !types.variable(term).declaration.same(method)) {
            return false;
        }
    }
    return true;
}
