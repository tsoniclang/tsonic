import { IdList } from "../../base/identity/list.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { wordPayload } from "../inputs/atomic.js";
import { definitionName, omittedAlias } from "../../names/declarations/declaration.js";
import { Entry, Inferred, TypeParameter, TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate, TypeAlias } from "../../syntax/nodes/declaration.js";
import { boundCount, defaultOf, requiredCount, writtenCount } from "../../names/bindings/arguments.js";
import { typeParameterCount, typeParameters } from "../../names/bindings/inputs.js";
import { BoundEntry, AliasUse, type TypeId, type TypeRow, type TypeList } from "../../types/rows/type-rows.js";
import { is, Error, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type DeclaredType, type TypeBinding, type TypeBinder, typeSource } from "../../names/declarations/symbol.js";
import {
    kindChar,
    kindNominal,
    kindUnion,
    Kind,
    libraryKind,
    scalarDomain,
    kindCallable,
    kindVoid,
    kindWildcard,
    kindRecord,
} from "../../types/domains/domains.js";
import { libraryWord, libraryTask } from "../../names/declarations/standard.js";
import { chargeSubstitution } from "../../diagnostics/dimensions.js";
import {
    issueSIG05,
    issueCAP01,
    issueKIND01,
    issueKIND02,
    issueKIND03,
    issueRESOURCE01,
    issueSIG03,
    issueSIG04,
    issueSIG08,
    issueAST05,
} from "../../diagnostics/codes.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds, omissions } from "../inputs/kinds.js";
import { inputPosition, lentPosition, sized } from "../../types/relations/requirements.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { closeOrigins } from "../inputs/origin-paths.js";
import { Annotations } from "../inputs/type-syntax.js";

// Resolve a written head against the declarations already collected.
// The scratch list and the obligation journal belong to this formation pass.
const quotedPlace = "Write ast<F> directly at a named const or a parameter of a function or method with a body.";
const quotedType = "The type inside ast must be a function type, as in ast<(user: User) => boolean>.";

const loanInside = "A loan is no part of another type. If it can be missing, write borrow<V | null>.";

// Both written applications and calls use this path. Null supplies the whole
// head, including defaulted slots. A partial has one entry per explicit hole.
export class ConstructorHead {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly source: DeclaredType;
    private readonly template: TypeId;

    constructor(syntax: Syntax, source: DeclaredType, template: TypeId) {
        this.syntax = syntax;
        this.source = source;
        this.template = template;
    }

    // Only erase a transparent alias with a one-to-one ordered forwarding
    // of its unrestricted parameters. Never solve an alias backwards.
    private forward(types: mut<Types>, template: TypeId, count: uint32): TypeId | null {
        const syntax: borrow<Syntax> = this.syntax;
        if (!is<TypeAlias>(syntax.production(this.source.site)) || !types.kind(template).same(kindNominal)) {
            return null;
        }
        const parameters = typeParameters(syntax, this.source.site);
        if (parameters === null || syntax.childCount(parameters) !== count) {
            return null;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const binder = syntax.child(parameters, i);
            if (boundCount(syntax, binder) !== 0 || defaultOf(syntax, binder) !== null) {
                return null;
            }
        }
        const target = types.nominalOwner(template);
        const list = typeParameters(syntax, syntax.definition(target.position));
        if (list === null) {
            return null;
        }
        let entries = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < types.argumentCount(template); i += 1) {
            const actual = types.argument(template, i);
            const shape = types.at(actual).shape;
            if (is<BoundEntry>(shape)) {
                const binder = syntax.child(list, i);
                if (
                    shape.depth !== 0 ||
                    shape.position !== entries.count() ||
                    boundCount(syntax, binder) !== 0 ||
                    defaultOf(syntax, binder) !== null
                ) {
                    return null;
                }
                entries.append(types.parameter(target, i));
            } else if (types.open(actual) || types.patterned(actual)) {
                return null;
            }
        }
        if (entries.count() !== count) {
            return null;
        }
        const range = types.list(entries);
        return types.constructorType(target, range, template);
    }

    abstract(
        types: mut<Types>,
        substitutions: mut<Substitutions>,
        argumentsList: TypeList | null,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        const owner = this.source.owner;
        const count =
            argumentsList === null ? typeParameterCount(this.syntax, this.source.site) : argumentsList.count();
        if (count === 0 || !reports.admitWork(chargeSubstitution, count, site)) {
            return null;
        }
        let entries = new IdList<TypeRow>();
        let actuals = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = argumentsList === null ? null : argumentsList.at(i);
            if (argument === null || types.kind(argument).same(kindWildcard)) {
                actuals.append(types.boundEntry(0, entries.count()));
                entries.append(types.parameter(owner, i));
            } else {
                actuals.append(argument);
            }
        }
        if (entries.count() === 0) {
            return null;
        }
        if (
            argumentsList !== null &&
            !substitutions.complete(types, omissions(this.syntax, owner), actuals, reports, site)
        ) {
            return null;
        }
        const bound = types.environment(owner, actuals, null);
        const template = substitutions.project(types, bound, this.template, reports, site);
        if (template === null) {
            return null;
        }
        const forward = this.forward(types, template, entries.count());
        if (forward !== null) {
            return forward;
        }
        const range = types.list(entries);
        return types.constructorType(owner, range, template);
    }
}

export class NamedTypes {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly annotations: borrow<Annotations, annotations>;
    private readonly kinds: borrow<Kinds, kinds>;
    private substitutions: mut<Substitutions, substitutions>;
    private items: mut<TypeList, items>;

    constructor(
        bindings: Bindings,
        annotations: Annotations,
        kinds: Kinds,
        substitutions: mut<Substitutions>,
        items: mut<TypeList>,
    ) {
        this.bindings = bindings;
        this.annotations = annotations;
        this.kinds = kinds;
        this.substitutions = substitutions;
        this.items = items;
    }

    private constructorArgument(
        this: mut<NamedTypes>,
        types: mut<Types>,
        node: NodeId,
        binder: NodeId,
        reports: mut<Reports>,
    ): TypeId | null {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const application = is<TypeApplication>(syntax.production(node));
        const head = application ? syntax.child(node, 0) : node;
        const target = bindings.sourceType(head);
        const formal = this.annotations.get(binder);
        if (formal === null || !bindings.hasType(head)) {
            return null;
        }
        const site = syntax.span(node);
        const declared = syntax.span(binder);
        const expected = types.constructorArity(formal);
        let arity: uint32 = 0;
        if (target !== null) {
            const declaration = syntax.production(typeSource(target).site);
            const template = this.annotations.get(typeSource(target).site);
            if (template === null) {
                return null;
            }
            if (is<TypeBinder>(target)) {
                arity = types.constructorArity(template);
                if (arity === expected) {
                    return template;
                }
            } else if (
                !(is<Aggregate>(declaration) && declaration.role.same(contractInterface)) &&
                !types.kind(template).same(kindVoid)
            ) {
                const source = typeSource(target);
                if (application) {
                    const value = this.apply(types, node, target, template, reports);
                    if (value === null) {
                        return null;
                    }
                    arity = types.constructorArity(value);
                    if (arity === expected) {
                        return value;
                    }
                } else {
                    arity = typeParameterCount(syntax, source.site);
                    if (arity === expected) {
                        const named = new ConstructorHead(syntax, source, template);
                        return named.abstract(types, this.substitutions, null, reports, syntax.span(node));
                    }
                }
            }
        }
        reports.report(Finding.difference(issueKIND02, site, declared, expected, arity));
        return null;
    }

    private consuming(node: NodeId, head: NodeId, types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        const item =
            !node.same(head) && syntax.childCount(node) === 2 ? this.annotations.get(syntax.child(node, 1)) : null;
        if (item !== null && types.kind(item).same(kindCallable)) {
            return types.qualify(item, false, false, true);
        }
        reports.report(Finding.hinted(issueCAP01, syntax.span(head), null, "Use once with one function type."));
        return null;
    }

    private standard(
        this: mut<NamedTypes>,
        node: NodeId,
        target: CoreDeclaration,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        const application = is<TypeApplication>(data);
        const head = is<TypeApplication>(data) ? data.head.of(node) : node;
        if (target.isWhere()) {
            reports.report(Finding.plain(issueKIND01, syntax.span(head), null));
            return null;
        }
        if (target.isOnce()) {
            return this.consuming(node, head, types, reports);
        }
        if (
            target.isComptimeOperation() ||
            target.isConstructorBound() ||
            target.isUnsafeClaim() ||
            target.isThreadBound() ||
            target.isMustNotSuspend() ||
            target.isCapability()
        ) {
            reports.report(Finding.plain(issueCAP01, syntax.span(head), null));
            return null;
        }
        if (application && this.annotations.loans.permits(syntax, node)) {
            const referent = syntax.child(node, 1);
            const type = this.annotations.get(referent);
            if (type === null) {
                return null;
            }
            // A map describes loans carried by the result. Only a loan itself needs a value after substitution.
            if (target.isOriginContract() && !types.kind(type).same(kindVoid)) {
                return type;
            }
            return this.substitutions.requirements().value(types, type, lentPosition, reports, syntax.span(referent))
                ? type
                : null;
        }
        if (target.isQuotedAccess()) {
            return this.quoted(node, target, types, reports);
        }
        if (
            target.isOriginContract() ||
            target.isBorrowAccess() ||
            target.isMutableAccess() ||
            target.isOwnedAccess()
        ) {
            if (
                !application ||
                syntax.childCount(node) !== 2 ||
                target.isBorrowAccess() ||
                target.isOriginContract() ||
                !this.annotations.permits(node, target)
            ) {
                reports.report(
                    Finding.hinted(
                        issueSIG08,
                        syntax.span(node),
                        null,
                        application && target.isBorrowAccess() ? loanInside : null,
                    ),
                );
                return null;
            }
            return this.annotations.get(syntax.child(node, 1));
        }
        if (target.isScalar() || target.isCharacter()) {
            if (!application) {
                return types.primitive(target.isCharacter() ? kindChar : new Kind(scalarDomain(target)));
            }
            reports.report(Finding.difference(issueSIG04, syntax.span(head), null, "TypeConstructor", "Type"));
            return null;
        }
        if (target.isLibrary()) {
            return this.library(node, target, types, reports);
        }
        throw new Error("Unknown standard type");
    }

    private library(
        this: mut<NamedTypes>,
        node: NodeId,
        target: CoreDeclaration,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        const head = is<TypeApplication>(data) ? data.head.of(node) : node;
        const count: uint32 = is<TypeApplication>(data) ? syntax.childCount(node) - 1 : 0;
        if (count !== target.arity()) {
            reports.report(Finding.difference(issueSIG03, syntax.span(node), null, target.arity(), count));
            return null;
        }
        this.items.clear();
        for (let index: uint32 = 1; index <= count; index += 1) {
            const argument = syntax.child(node, index);
            const actual = this.annotations.get(argument);
            if (actual === null) {
                return null;
            }
            if (
                target.denotes(libraryWord) &&
                !types.kind(actual).same(kindWildcard) &&
                !wordPayload(this.bindings, types, actual, false)
            ) {
                reports.report(
                    Finding.hinted(
                        issueRESOURCE01,
                        syntax.span(argument),
                        syntax.span(head),
                        "A word requires an integer, boolean or native pointer.",
                    ),
                );
                return null;
            }
            if (target.denotes(libraryTask) && !sized(types, actual, reports, syntax.span(argument))) {
                return null;
            }
            if (
                !target.denotes(libraryTask) &&
                !this.substitutions.requirements().value(types, actual, inputPosition, reports, syntax.span(argument))
            ) {
                return null;
            }
            this.items.append(actual);
        }
        return types.library(libraryKind(target), this.items);
    }

    // The function type of a quoted argument or constant is F.
    private quoted(node: NodeId, target: CoreDeclaration, types: Types, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        if (
            !is<TypeApplication>(syntax.production(node)) ||
            syntax.childCount(node) !== 2 ||
            !this.annotations.permits(node, target)
        ) {
            reports.report(Finding.hinted(issueAST05, syntax.span(node), null, quotedPlace));
            return null;
        }
        const written = syntax.child(node, 1);
        const type = this.annotations.get(written);
        if (type === null || types.kind(type).same(kindCallable)) {
            return type;
        }
        reports.report(Finding.hinted(issueAST05, syntax.span(written), null, quotedType));
        return null;
    }

    named(
        this: mut<NamedTypes>,
        node: NodeId,
        types: mut<Types>,
        directInput: boolean,
        reports: mut<Reports>,
    ): TypeId | null {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        if (bindings.wildcardOwner(node) !== null) {
            return types.wildcard();
        }
        const expected = this.kinds.binder(node);
        if (expected !== null) {
            return this.constructorArgument(types, node, expected, reports);
        }
        const application = is<TypeApplication>(syntax.production(node));
        const head = application ? syntax.child(node, 0) : node;
        const hasValue = directInput && !application && bindings.inputSource(node) !== null;
        const target = bindings.sourceType(head);
        if (target === null) {
            const role = bindings.coreType(head);
            if (role === null || (hasValue && !role.isScalar() && !role.isCharacter())) {
                return null;
            }
            return this.standard(node, role, types, reports);
        }
        const declaration = syntax.production(typeSource(target).site);
        const contract = is<Aggregate>(declaration) && declaration.role.same(contractInterface);
        if (hasValue && contract) {
            return null;
        }
        const value = contract ? this.annotations.interfaceType(typeSource(target).owner) : null;
        const source = typeSource(target).site;
        const declared = syntax.span(
            is<TypeParameter>(declaration)
                ? declaration.name.of(source)
                : is<Entry>(declaration)
                  ? declaration.label === null
                      ? source
                      : declaration.label.of(source)
                  : is<Inferred>(declaration)
                    ? declaration.name.of(source)
                    : definitionName(syntax, source),
        );
        if (contract && value === null) {
            if (this.annotations.requiresStatic(typeSource(target).owner)) {
                reports.report(Finding.plain(issueSIG05, syntax.span(head), null));
            } else {
                reports.report(Finding.plain(issueCAP01, syntax.span(head), declared));
            }
            return null;
        }
        if (
            is<TypeBinder>(target) &&
            bindings.staticBound(typeSource(target).site) !== null &&
            !directInput &&
            this.kinds.staticBinder(node) === null
        ) {
            reports.report(Finding.plain(issueKIND03, syntax.span(node), declared));
            return null;
        }
        const supplied = writtenCount(syntax, node);
        const bindingSite = is<Inferred>(declaration) ? declaration.name.of(source) : source;
        const binder = is<TypeBinder>(target) ? this.annotations.get(bindingSite) : null;
        if (is<TypeBinder>(target) && binder === null) {
            return null;
        }
        const required = binder === null ? typeParameterCount(syntax, source) : types.constructorArity(binder);
        const least = binder === null ? requiredCount(syntax, source) : required;
        if (required === 0 && application) {
            reports.report(Finding.difference(issueSIG04, syntax.span(head), declared, "TypeConstructor", "Type"));
            return null;
        }
        if (!contract && directInput && least > 0 && !application) {
            const template = this.annotations.get(typeSource(target).site);
            if (template === null) {
                return null;
            }
            if (is<TypeBinder>(target)) {
                return template;
            }
            if (!types.kind(template).same(kindVoid)) {
                const named = new ConstructorHead(syntax, typeSource(target), template);
                return named.abstract(types, this.substitutions, null, reports, syntax.span(node));
            }
            if (!hasValue) {
                reports.report(Finding.difference(issueKIND02, syntax.span(node), declared, required, 0));
            }
            return null;
        }
        const pattern = supplied > 0 && bindings.wildcardOwner(syntax.child(node, 1)) !== null;
        if (supplied > required || (supplied < required && (pattern || binder !== null))) {
            reports.report(Finding.difference(issueSIG03, syntax.span(node), declared, required, supplied));
            return null;
        }
        const template = value ?? this.annotations.get(bindingSite);
        if (template === null || required === 0) {
            return template;
        }
        const usage = syntax.span(node);
        const applied = this.apply(types, node, target, template, reports);
        if (applied !== null && !directInput && types.constructorArity(applied) !== 0) {
            reports.report(Finding.plain(issueKIND01, usage, null));
            return null;
        }
        return applied;
    }

    private apply(
        this: mut<NamedTypes>,
        types: mut<Types>,
        node: NodeId,
        target: TypeBinding,
        template: TypeId,
        reports: mut<Reports>,
    ): TypeId | null {
        const syntax = this.bindings.syntax();
        const supplied = writtenCount(syntax, node);
        let open = false;
        this.items.clear();
        for (let position: uint32 = 0; position < supplied; position += 1) {
            const argument = syntax.child(node, position + 1);
            const actual = this.annotations.get(argument);
            if (actual === null) {
                return null;
            }
            if (this.bindings.hole(argument) && this.bindings.wildcardOwner(argument) === null) {
                open = true;
            }
            this.items.append(actual);
        }
        const site = syntax.span(node);
        if (is<TypeBinder>(target)) {
            if (!reports.admitWork(chargeSubstitution, supplied, site)) {
                return null;
            }
            if (open) {
                reports.report(Finding.plain(issueKIND01, site, null));
                return null;
            }
            const result = this.substitutions.apply(types, template, this.items, reports, site);
            return result !== null && closeOrigins(types, node, result, reports, site) ? result : null;
        }
        const source = typeSource(target);
        if (open) {
            if (this.substitutions.bind(types, source.owner, this.items, reports, site) === null) {
                return null;
            }
            const named = new ConstructorHead(syntax, source, template);
            return named.abstract(types, this.substitutions, this.items, reports, site);
        }
        if (!this.substitutions.complete(types, omissions(syntax, source.owner), this.items, reports, site)) {
            return null;
        }
        const bound = this.substitutions.bind(types, source.owner, this.items, reports, site);
        const result = bound === null ? null : this.substitutions.project(types, bound, template, reports, site);
        if (
            result !== null &&
            this.items.count() !== 0 &&
            types.kind(result).same(types.kind(template)) &&
            (types.kind(result).same(kindUnion) || types.kind(result).same(kindRecord)) &&
            is<TypeAlias>(syntax.production(source.site)) &&
            !omittedAlias(syntax, source.site)
        ) {
            const args = types.list(this.items);
            types.aliasUses.record(result, new AliasUse(source.owner, template, args));
        }
        return result;
    }
}
