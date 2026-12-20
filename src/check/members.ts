import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { accepts, supportsCopy } from "../types/relations.js";
import { type BodyBuilder, EvaluationAction, FieldAction, MethodSelection } from "./operations.js";

export class Initialization {
    readonly owner: DeclarationId;
    private assigned = new PairIndex();

    private next: uint32;

    constructor(owner: DeclarationId) {
        this.owner = owner;
        this.next = owner.index() + 1;
    }

    ready(field: DeclarationId): boolean { return this.assigned.lookup(field.index(), 0) !== null; }

    set(this: mut<Initialization>, field: DeclarationId, node: NodeId): void {
        this.assigned.insert(field.index(), 0, node.index());
    }

    allReady(this: mut<Initialization>, syntax: Syntax, bindings: Bindings): boolean {
        while (this.next < bindings.count() && syntax.containingDeclaration(this.next) === this.owner.index()) {
            const member = bindings.declarationAt(this.next);
            if (syntax.kind(bindings.definition(member)) === "Field" && !this.ready(member)) return false;
            this.next += 1;
        }
        return true;
    }

    complete(syntax: Syntax, bindings: Bindings, exit: NodeId, reports: mut<Reports>): boolean {
        let valid = true;
        for (let index: uint32 = this.next; index < bindings.count(); index += 1) {
            if (syntax.containingDeclaration(index) !== this.owner.index()) break;
            const field = bindings.declarationAt(index);
            if (syntax.kind(bindings.definition(field)) !== "Field" || this.ready(field)) continue;
            valid = false;
            if (!reports.report(Finding.member("FIELD01", syntax.span(exit), syntax.span(bindings.nameNode(field))))) return false;
        }
        return valid;
    }
}

export function receiver(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, node: NodeId,
    selected: boolean, owned: boolean, initialization: Initialization | null, reports: mut<Reports>): EvaluationAction | null {
    const parent = bindings.parent(owner);
    const form = syntax.kind(bindings.definition(owner));
    if (parent === null || (form !== "Method" && (initialization === null || !selected))) {
        reports.report(Finding.member("FIELD03", syntax.span(node), null));
        return null;
    }
    const type = headers.declaredType(parent);
    if (owned && !supportsCopy(headers.types(), type, "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (!reports.stopped()) reports.report(Finding.mismatch("BODY04", syntax.span(node),
            syntax.span(bindings.nameNode(parent)), "ImplicitlyCopyable", headers.types().kind(type)));
        return null;
    }
    return new EvaluationAction(owned ? "ReceiverCopy" : "Receiver", type);
}

export function writable(syntax: Syntax, bindings: Bindings, headers: Headers, caller: DeclarationId,
    builder: BodyBuilder, site: NodeId): boolean {
    let node = syntax.ungroup(site);
    while (true) {
        const base = builder.action(node);
        if (base?.kind === "Receiver") {
            return syntax.kind(bindings.definition(caller)) === "Constructor" || headers.receiverAccess(caller) === "Mut";
        }
        if (base?.kind === "ParameterRead" || base?.kind === "ParameterPlace") {
            return headers.types().parameterAccess(headers.callableType(caller), base.parameter) === "MutArgument";
        }
        if (base?.kind === "LocalRead" || base?.kind === "LocalPlace") return syntax.kind(base.local) !== "Const";
        if ((base?.kind !== "FieldRead" && base?.kind !== "FieldPlace")
            || syntax.readonlyField(bindings.definition(base.field))) return false;
        node = syntax.ungroup(syntax.child(node, 0));
    }
}

export function selectMember(syntax: Syntax, bindings: Bindings, caller: DeclarationId, headers: Headers,
    node: NodeId, builder: mut<BodyBuilder>, initialization: mut<Initialization> | null, destination: "Write" | "Update" | null,
    invoked: boolean, owned: boolean, reports: mut<Reports>): FieldAction | MethodSelection | null {
    const base = builder.action(syntax.ungroup(syntax.child(node, 0)));
    if (base === null) return null;
    const name = syntax.child(node, 1);
    const types = headers.types();
    const owner = types.kind(base.type) === "Nominal" ? types.nominalOwner(base.type) : null;
    const shared = base.kind === "ClassQualifier";
    const member = owner === null ? null : bindings.member(owner, name, shared ? "Static" : "Instance");
    if (owner === null || member === null) {
        reports.report(Finding.member("FIELD04", syntax.span(name), owner === null ? null : syntax.span(bindings.nameNode(owner))));
        return null;
    }
    const related = syntax.span(bindings.nameNode(member));
    if (syntax.restricted(bindings.definition(member)) && bindings.parent(caller)?.index() !== owner.index()) {
        reports.report(Finding.member("FIELD02", syntax.span(name), related));
        return null;
    }
    if (!headers.resolved(member)) return null;
    const declaration = bindings.definition(member);
    const type = shared ? headers.declaredType(member)
        : builder.substitutions.member(types, base.type, headers.declaredType(member), reports, syntax.span(name));
    if (type === null) return null;
    if (syntax.kind(declaration) !== "Field") {
        if (!invoked || syntax.typeParameterCount(declaration) !== 0) {
            reports.report(Finding.unselected(syntax.span(name), related));
            return null;
        }
        if (base.kind === "Receiver" && initialization !== null && !initialization.allReady(syntax, bindings)) {
            reports.report(Finding.member("FIELD03", syntax.span(node), related));
            return null;
        }
        const receiver = syntax.child(node, 0);
        const access = shared ? "Static" : headers.receiverAccess(member);
        builder.decide(name, new MethodSelection("MethodName", type, member, receiver, access));
        return new MethodSelection("MethodTarget", type, member, receiver, access);
    }
    if (destination !== null) {
        const empty = base.kind === "Receiver" && initialization !== null && !initialization.ready(member);
        if (empty && destination === "Update") {
            reports.report(Finding.member("FIELD05", syntax.span(name), related));
            return null;
        }
        if (!empty && (syntax.readonlyField(declaration) || !writable(syntax, bindings, headers, caller, builder, syntax.child(node, 0)))) {
            reports.report(Finding.member("FIELD06", syntax.span(node), related));
            return null;
        }
    } else if (base.kind === "Receiver" && initialization !== null && !initialization.ready(member)) {
        reports.report(Finding.member("FIELD05", syntax.span(name), related));
        return null;
    } else if (owned && !supportsCopy(types, type, "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY04", syntax.span(node), related, "ImplicitlyCopyable", types.kind(type)));
        }
        return null;
    }
    builder.decide(name, new FieldAction("FieldName", type, member));
    return new FieldAction(destination !== null ? "FieldPlace" : owned ? "FieldCopy" : "FieldRead", type, member);
}

export function assignField(syntax: Syntax, bindings: Bindings, headers: Headers, node: NodeId, builder: BodyBuilder,
    initialization: mut<Initialization> | null, reports: mut<Reports>): FieldAction | null {
    const left = syntax.child(node, 0);
    const projection = syntax.ungroup(left);
    const place = builder.action(projection);
    if (place === null) return null;
    if (place.kind !== "FieldPlace") {
        reports.report(Finding.member("FIELD06", syntax.span(left), null));
        return null;
    }
    const field = place.field;
    const base = syntax.ungroup(syntax.child(projection, 0));
    const constructing = builder.action(base)?.kind === "Receiver" ? initialization : null;
    const related = syntax.span(bindings.nameNode(field));
    const right = syntax.child(node, 1);
    const value = builder.action(right);
    if (value === null) return null;
    const types = headers.types();
    if (!accepts(types, place.type, value.type, reports, syntax.span(right))) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY02", syntax.span(right), related, types.kind(place.type), types.kind(value.type)));
        }
        return null;
    }
    const empty = constructing !== null && !constructing.ready(field);
    if (empty) constructing.set(field, node);
    return new FieldAction(empty ? "InitializeField" : "ReplaceField", types.primitive("Void"), field);
}
