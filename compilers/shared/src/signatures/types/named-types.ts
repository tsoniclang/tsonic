import { wordPayload } from "../inputs/atomic.js";
import { definitionName } from "../../names/declarations/declaration.js";
import { TypeParameter, TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate } from "../../syntax/nodes/declaration.js";
import { requiredCount, writtenCount } from "../../names/bindings/arguments.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import { is, Error, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type TypeBinding, type TypeBinder, typeSource } from "../../names/declarations/symbol.js";
import {
    kindChar,
    Kind,
    libraryKind,
    scalarDomain,
    kindCallable,
    kindVoid,
    kindWildcard,
} from "../../types/domains/domains.js";
import { libraryWord, libraryTask } from "../../names/declarations/standard.js";
import { chargeSubstitution } from "../../diagnostics/dimensions.js";
import {
    issueCAP01,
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
import { Kinds } from "../inputs/kinds.js";
import { inputPosition, lentPosition, sized } from "../../types/relations/requirements.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { closeOrigins } from "../inputs/origin-paths.js";
import { Annotations } from "../inputs/type-syntax.js";

// Resolve a written head against the declarations already collected.
// The scratch list and the obligation journal belong to this formation pass.
const quotedPlace = "ast<F> stands directly at a parameter of a function or a method with a body.";
const quotedType =
    "An ast parameter takes an arrow, so its type is a function type, as in ast<(user: User) => boolean>.";

const loanInside = "A loan is no part of another type. If it can be missing, write borrow<V | null>.";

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

    private constructorArgument(types: mut<Types>, node: NodeId, binder: NodeId, reports: mut<Reports>): TypeId | null {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const target = bindings.sourceType(node);
        const formal = this.annotations.get(binder);
        if (formal === null || !bindings.hasType(node)) {
            return null;
        }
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
                types.bounds.takesTypes(typeSource(target).owner) &&
                !types.kind(template).same(kindVoid)
            ) {
                arity = typeParameterCount(syntax, typeSource(target).site);
                if (arity === expected) {
                    return types.constructorType(typeSource(target).owner, arity, template);
                }
            }
        }
        reports.report(Finding.difference(issueKIND02, syntax.span(node), syntax.span(binder), expected, arity));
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

    // `ast<F>` at a parameter. The type of the parameter is `F`.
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
            is<TypeParameter>(declaration) ? declaration.name.of(source) : definitionName(syntax, source),
        );
        if (contract && value === null) {
            reports.report(Finding.plain(issueCAP01, syntax.span(head), declared));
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
        const binder = is<TypeBinder>(target) ? this.annotations.get(source) : null;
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
            if (types.bounds.takesTypes(typeSource(target).owner) && !types.kind(template).same(kindVoid)) {
                return types.constructorType(typeSource(target).owner, required, template);
            }
            if (!hasValue) {
                reports.report(Finding.difference(issueKIND02, syntax.span(node), declared, required, 0));
            }
            return null;
        }
        if (supplied > required || supplied < least) {
            reports.report(
                Finding.difference(
                    issueSIG03,
                    syntax.span(node),
                    declared,
                    supplied < least ? least : required,
                    supplied,
                ),
            );
            return null;
        }
        const template = value ?? this.annotations.get(typeSource(target).site);
        if (template === null || required === 0) {
            return template;
        }
        return this.apply(types, node, target, template, reports);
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
            const actual = this.annotations.get(syntax.child(node, position + 1));
            if (actual === null) {
                return null;
            }
            if (types.kind(actual).same(kindWildcard)) {
                open = true;
            }
            this.items.append(actual);
        }
        if (is<TypeBinder>(target)) {
            if (!reports.admitWork(chargeSubstitution, supplied, syntax.span(node))) {
                return null;
            }
            for (let index: uint32 = 0; index < supplied; index += 1) {
                const site = syntax.span(syntax.child(node, index + 1));
                if (
                    !this.substitutions.requirements().value(types, this.items.at(index), inputPosition, reports, site)
                ) {
                    return null;
                }
            }
            return types.kind(template).open()
                ? types.application(template, this.items)
                : this.close(types, node, template, reports);
        }
        const site = syntax.span(node);
        const source = typeSource(target);
        const count = typeParameterCount(syntax, source.site);
        if (open && supplied < count) {
            reports.report(
                Finding.difference(
                    issueSIG03,
                    site,
                    syntax.span(this.bindings.nameNode(source.owner)),
                    count,
                    supplied,
                ),
            );
            return null;
        }
        if (!this.substitutions.complete(types, source.owner, this.items, reports, site)) {
            return null;
        }
        const bound = this.substitutions.bind(types, source.owner, this.items, reports, site);
        return bound === null ? null : this.substitutions.project(types, bound, template, reports, site);
    }

    // In a text of `code` the name before the arguments stands for a class.
    private close(
        this: mut<NamedTypes>,
        types: mut<Types>,
        node: NodeId,
        template: TypeId,
        reports: mut<Reports>,
    ): TypeId | null {
        const site = this.bindings.syntax().span(node);
        const target = types.constructorInfo(template);
        const bound = this.substitutions.bind(types, target.declaration, this.items, reports, site);
        const type = bound === null ? null : this.substitutions.project(types, bound, target.template, reports, site);
        return type !== null && closeOrigins(types, node, type, reports, site) ? type : null;
    }
}
