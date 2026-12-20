import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { accepts, implicitCopy } from "../types/relations.js";
import { type BodyBuilder, EvaluationAction, FieldAction } from "./operations.js";

export class Initialization {
    readonly owner: DeclarationId;
    private assigned = new PairIndex();

    constructor(owner: DeclarationId) { this.owner = owner; }

    ready(field: DeclarationId): boolean { return this.assigned.lookup(field.index(), 0) !== null; }

    set(this: mut<Initialization>, field: DeclarationId, node: NodeId): void {
        this.assigned.insert(field.index(), 0, node.index());
    }

    complete(syntax: Syntax, bindings: Bindings, exit: NodeId, reports: mut<Reports>): boolean {
        let valid = true;
        for (let index: uint32 = this.owner.index() + 1; index < bindings.count(); index += 1) {
            if (syntax.containingDeclaration(index) !== this.owner.index()) break;
            const field = bindings.declarationAt(index);
            if (syntax.kind(bindings.definition(field)) !== "Field" || this.ready(field)) continue;
            valid = false;
            if (!reports.report(Finding.member("FIELD01", syntax.span(exit), syntax.span(bindings.nameNode(field))))) return false;
        }
        return valid;
    }
}

export function receiver(syntax: Syntax, headers: Headers, node: NodeId, selected: boolean,
    initialization: Initialization | null, reports: mut<Reports>): EvaluationAction | null {
    if (!selected || initialization === null) {
        reports.report(Finding.member("FIELD03", syntax.span(node), null));
        return null;
    }
    return new EvaluationAction("Receiver", headers.declaredType(initialization.owner));
}

export function field(syntax: Syntax, bindings: Bindings, headers: Headers, node: NodeId, builder: mut<BodyBuilder>,
    initialization: Initialization | null, destination: boolean, owned: boolean, reports: mut<Reports>): FieldAction | null {
    const base = builder.action(syntax.child(node, 0));
    if (base === null) return null;
    const name = syntax.child(node, 1);
    const types = headers.types();
    const owner = types.kind(base.type) === "Nominal" ? types.nominalOwner(base.type) : null;
    const member = owner === null ? null : bindings.member(owner, name);
    if (owner === null || member === null) {
        reports.report(Finding.member("FIELD04", syntax.span(name), owner === null ? null : syntax.span(bindings.nameNode(owner))));
        return null;
    }
    const related = syntax.span(bindings.nameNode(member));
    if (syntax.restricted(bindings.definition(member)) && initialization?.owner.index() !== owner.index()) {
        reports.report(Finding.member("FIELD02", syntax.span(name), related));
        return null;
    }
    if (!headers.resolved(member)) return null;
    const type = builder.substitutions.member(types, base.type, headers.declaredType(member), reports, syntax.span(name));
    if (type === null) return null;
    if (destination) {
        if (base.kind !== "Receiver" || initialization === null) {
            reports.report(Finding.member("FIELD06", syntax.span(node), related));
            return null;
        }
    } else if (base.kind === "Receiver" && !initialization?.ready(member)) {
        reports.report(Finding.member("FIELD05", syntax.span(name), related));
        return null;
    } else if (owned && !implicitCopy(types, type, reports, syntax.span(node))) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY04", syntax.span(node), related, "ImplicitlyCopyable", types.kind(type)));
        }
        return null;
    }
    builder.decide(name, new FieldAction("FieldName", type, member));
    return new FieldAction(destination ? "FieldPlace" : owned ? "FieldCopy" : "FieldRead", type, member);
}

export function assignField(syntax: Syntax, bindings: Bindings, headers: Headers, node: NodeId, builder: BodyBuilder,
    initialization: mut<Initialization> | null, reports: mut<Reports>): FieldAction | null {
    const left = syntax.child(node, 0);
    const place = builder.action(left);
    if (place === null) return null;
    if (place.kind !== "FieldPlace" || initialization === null) {
        reports.report(Finding.member("FIELD06", syntax.span(left), null));
        return null;
    }
    const field = place.field;
    const previous = initialization.ready(field);
    const related = syntax.span(bindings.nameNode(field));
    if (previous && syntax.readonlyField(bindings.definition(field))) {
        reports.report(Finding.member("FIELD06", syntax.span(left), related));
        return null;
    }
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
    initialization.set(field, node);
    return new FieldAction(previous ? "ReplaceField" : "InitializeField", types.primitive("Void"), field);
}
