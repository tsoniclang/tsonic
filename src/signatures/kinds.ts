import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { readLiteral } from "../types/literals.js";

function readArity(syntax: Syntax, bindings: Bindings, bound: NodeId, reports: mut<Reports>): uint32 {
    const head = syntax.constraintHead(bound);
    const binding = bindings.typeBinding(head);
    if (binding === null) return 0;
    if (binding.kind === "ConstructorBound" && syntax.childCount(bound) === 2) {
        const argument = syntax.child(bound, 1);
        if (syntax.kind(argument) === "ArityLiteral") {
            const span = syntax.span(argument);
            if (!reports.admitWork("literal", span.end() - span.start(), span)) return 0;
            const value = readLiteral(syntax.fileOf(argument).parsed.unit().text(), span, "Integer");
            if (value !== null && value.numerator.bits() <= 32 && value.numerator.low() !== 0) return value.numerator.low();
        }
    }
    reports.report(Finding.kindBound(syntax.span(bound)));
    return 0;
}

export class Kinds {
    private shapes = new PairIndex();
    private declarations = new PairIndex();
    private restricted = new PairIndex();
    private requests = new PairIndex();

    declare(this: mut<Kinds>, syntax: Syntax, bindings: Bindings, types: mut<Types>, owner: DeclarationId,
        reports: mut<Reports>): boolean {
        const parameters = syntax.typeParameters(bindings.definition(owner));
        if (parameters === null) return true;
        let shape: uint32 = 0;
        for (let position: uint32 = 0; position < syntax.childCount(parameters); position += 1) {
            const binder = syntax.child(parameters, position);
            let arity: uint32 = 0;
            if (syntax.childCount(binder) > 1) {
                this.restricted.insert(owner.index(), 0, 0);
                arity = readArity(syntax, bindings, syntax.child(binder, 1), reports);
                if (reports.stopped()) return false;
                if (arity > 0) types.declareKind(owner, position, arity);
            }
            const next = this.shapes.count() + 1;
            shape = this.shapes.insert(shape, arity, next) ?? next;
        }
        this.declarations.insert(owner.index(), 0, shape);
        return true;
    }

    shape(owner: DeclarationId): uint32 { return this.declarations.lookup(owner.index(), 0) ?? 0; }

    expect(this: mut<Kinds>, syntax: Syntax, types: Types, target: NodeId, owner: DeclarationId,
        reports: mut<Reports>): boolean {
        if (this.restricted.lookup(owner.index(), 0) === null) return true;
        const parameters = syntax.typeParameters(syntax.definition(owner.index()));
        if (parameters === null) throw new Error("Missing kind parameters");
        if (syntax.childCount(target) !== syntax.childCount(parameters) + 1) return true;
        for (let slot: uint32 = 0; slot < syntax.childCount(parameters); slot += 1) {
            const arity = types.binderArity(owner, slot);
            if (arity === 0) continue;
            const binder = syntax.child(parameters, slot);
            let site = syntax.child(target, slot + 1);
            while (syntax.kind(site) === "GroupedType") site = syntax.child(site, 0);
            if (syntax.kind(site) === "TypeName") this.requests.insert(site.index(), 0, binder.index());
            else if (!reports.report(Finding.kindArgument(syntax.span(site), syntax.span(binder), arity, 0))) return false;
        }
        return true;
    }

    binder(node: NodeId): NodeId | null {
        const index = this.requests.lookup(node.index(), 0);
        return index === null ? null : new NodeId(index);
    }

    unrestricted(owner: DeclarationId): boolean {
        return this.restricted.lookup(owner.index(), 0) === null;
    }
}
