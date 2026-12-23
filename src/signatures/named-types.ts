import { definitionName } from "../names/declaration.js";
import { TypeParameter, TypeApplication } from "../syntax/type-syntax.js";
import { contractInterface } from "../syntax/declaration-roles.js";
import { Contract as Aggregate } from "../syntax/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import { type TypeId, type TypeList } from "../types/type-rows.js";
import { is, Error, type borrow, type mut, type uint32 } from "../platform/core.js";
import { type TypeBinding, type TypeBinder, type DeclaredType, typeSource } from "../names/symbol.js";
import { Kind, libraryKind, scalarDomain, atomicDomain, kindVoid, kindWildcard, hasEntries } from "../types/domains.js";
import { libraryAtomic, libraryTask } from "../names/standard.js";
import { chargeSubstitution } from "../diagnostics/dimensions.js";
import { issueCAP01, issueKIND02, issueKIND03, issueRESOURCE01, issueSIG03, issueSIG04, issueSIG08,
    issueMAP01 } from "../diagnostics/codes.js";
import type { CoreDeclaration } from "../names/core.js";
import type { Bindings } from "../names/scopes.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Types } from "../types/formation.js";
import { Kinds } from "./kinds.js";
import { isKey } from "../types/keys.js";
import { inputPosition, lentPosition, sized } from "../types/requirements.js";
import { Substitutions } from "../types/substitution.js";
import { Annotations } from "./type-syntax.js";

// Resolve a written head against the declarations already collected.
// The scratch list and the obligation journal belong to this formation pass.
export class NamedTypes {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly annotations: borrow<Annotations, annotations>;
    private readonly kinds: borrow<Kinds, kinds>;
    private substitutions: mut<Substitutions, substitutions>;
    private items: mut<TypeList, items>;

    constructor(bindings: Bindings, annotations: Annotations, kinds: Kinds, substitutions: mut<Substitutions>,
        items: mut<TypeList>) {
        this.bindings = bindings;
        this.annotations = annotations;
        this.kinds = kinds;
        this.substitutions = substitutions;
        this.items = items;
    }

    private constructorArgument(types: mut<Types>, node: NodeId,
        binder: NodeId, reports: mut<Reports>): TypeId | null {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const target = bindings.sourceType(node);
        const formal = this.annotations.get(binder);
        if (formal === null || !bindings.hasType(node)) return null;
        const expected = types.constructorArity(formal);
        let arity: uint32 = 0;
        if (target !== null) {
            const declaration = syntax.production(typeSource(target).site);
            const template = this.annotations.get(typeSource(target).site);
            if (template === null) return null;
            if (is<TypeBinder>(target)) {
                arity = types.constructorArity(template);
                if (arity === expected) return template;
            } else if (!(is<Aggregate>(declaration) && declaration.role.same(contractInterface)) && this.kinds.unrestricted(typeSource(target).owner)
                && !types.kind(template).same(kindVoid)) {
                arity = typeParameterCount(syntax, typeSource(target).site);
                if (arity === expected) return types.constructorType(typeSource(target).owner, arity, template);
            }
        }
        reports.report(Finding.difference(issueKIND02, syntax.span(node), syntax.span(binder), expected, arity));
        return null;
    }

    private standard(this: mut<NamedTypes>, node: NodeId, target: CoreDeclaration,
        types: mut<Types>, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        const application = is<TypeApplication>(data);
        const head = is<TypeApplication>(data) ? data.head.of(node) : node;
        if (target.isComptimeOperation() || target.isConstructorBound() || target.isCapability()) {
            reports.report(Finding.plain(issueCAP01, syntax.span(head), null));
            return null;
        }
        if (application && this.annotations.loans.permits(syntax, node)) {
            const referent = syntax.child(node, 1);
            const type = this.annotations.get(referent);
            if (type === null || !this.substitutions.requirements().value(types, type, lentPosition, reports, syntax.span(referent))) return null;
            return type;
        }
        if (target.isOriginContract() || target.isBorrowAccess() || target.isMutableAccess() || target.isOwnedAccess()) {
            if (!application || syntax.childCount(node) !== 2 || target.isBorrowAccess() || target.isOriginContract() || !this.annotations.permits(node, target.isMutableAccess())) {
                reports.report(Finding.plain(issueSIG08, syntax.span(node), null));
                return null;
            }
            return this.annotations.get(syntax.child(node, 1));
        }
        if (target.isScalar()) {
            if (!application) return types.primitive(new Kind(scalarDomain(target)));
            reports.report(Finding.difference(issueSIG04, syntax.span(head), null, "TypeConstructor", "Type"));
            return null;
        }
        if (target.isLibrary()) {
            const count: uint32 = application ? syntax.childCount(node) - 1 : 0;
            if (count !== target.arity()) {
                reports.report(Finding.difference(issueSIG03, syntax.span(node), null, target.arity(), count));
                return null;
            }
            this.items.clear();
            for (let index: uint32 = 1; index <= count; index += 1) {
                const argument = syntax.child(node, index);
                const actual = this.annotations.get(argument);
                if (actual === null) return null;
                if (target.denotes(libraryAtomic) && !types.kind(actual).same(kindWildcard) && !atomicDomain(types.kind(actual))) {
                    reports.report(Finding.plain(issueRESOURCE01, syntax.span(argument), syntax.span(head)));
                    return null;
                }
                if (index === 1 && hasEntries(libraryKind(target)) && !isKey(types.kind(actual))) {
                    reports.report(Finding.plain(issueMAP01, syntax.span(argument), syntax.span(head)));
                    return null;
                }
                if (target.denotes(libraryTask) && !sized(types, actual, reports, syntax.span(argument))) return null;
                if (!target.isIndex() && !target.denotes(libraryTask) && !this.substitutions.requirements().value(types, actual, inputPosition, reports, syntax.span(argument))) return null;
                this.items.append(actual);
            }
            return types.library(libraryKind(target), this.items);
        }
        throw new Error("Unknown standard type");
    }

    named(this: mut<NamedTypes>, node: NodeId,
        types: mut<Types>, directInput: boolean, reports: mut<Reports>): TypeId | null {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        if (bindings.wildcardOwner(node) !== null) return types.wildcard();
        const expected = this.kinds.binder(node);
        if (expected !== null) return this.constructorArgument(types, node, expected, reports);
        const application = is<TypeApplication>(syntax.production(node));
        const head = application ? syntax.child(node, 0) : node;
        const hasValue = directInput && !application && bindings.inputSource(node) !== null;
        const target = bindings.sourceType(head);
        if (target === null) {
            const role = bindings.coreType(head);
            if (role === null || (hasValue && !role.isScalar())) return null;
            return this.standard(node, role, types, reports);
        }
        const declaration = syntax.production(typeSource(target).site);
        const contract = is<Aggregate>(declaration) && declaration.role.same(contractInterface);
        if (hasValue && contract) return null;
        const value = contract ? this.annotations.interfaceType(typeSource(target).owner) : null;
        const source = typeSource(target).site;
        const declared = syntax.span(is<TypeParameter>(declaration) ? declaration.name.of(source) : definitionName(syntax, source));
        if (contract && value === null) {
            reports.report(Finding.plain(issueCAP01, syntax.span(head), declared));
            return null;
        }
        if (is<TypeBinder>(target) && bindings.staticBound(typeSource(target).site) !== null
            && !directInput && this.kinds.staticBinder(node) === null) {
            reports.report(Finding.plain(issueKIND03, syntax.span(node), declared));
            return null;
        }
        const supplied: uint32 = application ? syntax.childCount(node) - 1 : 0;
        const required = is<DeclaredType>(target)
            ? typeParameterCount(syntax, typeSource(target).site) : types.bounds.binderArity(typeSource(target).owner, target.position);
        if (required === 0 && application) {
            reports.report(Finding.difference(issueSIG04, syntax.span(head), declared, "TypeConstructor", "Type"));
            return null;
        }
        if (!contract && directInput && required > 0 && !application) {
            const template = this.annotations.get(typeSource(target).site);
            if (template === null) return null;
            if (is<TypeBinder>(target)) return template;
            if (this.kinds.unrestricted(typeSource(target).owner) && !types.kind(template).same(kindVoid)) {
                return types.constructorType(typeSource(target).owner, required, template);
            }
            if (!hasValue) reports.report(Finding.difference(issueKIND02, syntax.span(node), declared, required, 0));
            return null;
        }
        if (required !== supplied) {
            reports.report(Finding.difference(issueSIG03, syntax.span(node), declared, required, supplied));
            return null;
        }
        const template = value ?? this.annotations.get(typeSource(target).site);
        if (template === null || !application) return template;
        return this.apply(types, node, target, template, reports);
    }

    private apply(this: mut<NamedTypes>, types: mut<Types>, node: NodeId, target: TypeBinding,
        template: TypeId, reports: mut<Reports>): TypeId | null {
        const syntax = this.bindings.syntax();
        const supplied = syntax.childCount(node) - 1;
        this.items.clear();
        for (let position: uint32 = 0; position < supplied; position += 1) {
            const actual = this.annotations.get(syntax.child(node, position + 1));
            if (actual === null) return null;
            this.items.append(actual);
        }
        if (is<TypeBinder>(target)) {
            if (!reports.admitWork(chargeSubstitution, supplied, syntax.span(node))) return null;
            for (let index: uint32 = 0; index < supplied; index += 1) {
                const site = syntax.span(syntax.child(node, index + 1));
                if (!this.substitutions.requirements().value(types, this.items.at(index), inputPosition, reports, site)) return null;
            }
            return types.application(template, this.items);
        }
        const site = syntax.span(node);
        const bound = this.substitutions.bind(types, typeSource(target).owner, this.items, reports, site);
        return bound === null ? null : this.substitutions.project(types, bound, template, reports, site);
    }
}
