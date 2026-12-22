import { IdList } from "../base/id-list.js";
import { issueKIND02, issueKIND03, issueSIG03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { typeParameters } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { type CallableHeader, ClassHeader, type Headers, InterfaceHeader } from "../signatures/publication.js";
import { Application } from "../signatures/specialize.js";
import type { NodeId } from "../syntax/node.js";
import { noArguments, sameTypeId, type TypeId, type TypeRange, type TypeRow } from "../types/type-rows.js";
import { type Context, unwritten } from "./context.js";

// The application and signature chosen here stay together through lowering.
export class Selected implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly header: CallableHeader;

    constructor(declaration: DeclarationId, owner: TypeId | null, actuals: TypeRange, header: CallableHeader) {
        this.declaration = declaration;
        this.owner = owner;
        this.actuals = actuals;
        this.header = header;
    }
}

export function declaredOwner(bindings: Bindings, headers: Headers, declaration: DeclarationId): TypeId | null {
    const parent = bindings.parent(declaration);
    if (parent === null) return null;
    const owner = headers.at(parent);
    if (is<InterfaceHeader>(owner)) return owner.self;
    if (!is<ClassHeader>(owner)) throw new Error("Missing type of callable owner");
    return owner.type;
}

// The name belongs to the declaration. The arguments and receiver belong to this use.
export class Callee implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly header: CallableHeader;

    constructor(declaration: DeclarationId, owner: TypeId | null, header: CallableHeader) {
        this.declaration = declaration;
        this.owner = owner;
        this.header = header;
    }

    private argument(context: Context, index: uint32, site: NodeId, binder: NodeId, reports: mut<Reports>): TypeId | null {
        const actual = context.headers.typeAt(site);
        if (actual === null) return unwritten(site);
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        const arity = types.bounds.binderArity(this.declaration, index);
        const found = types.constructorArity(actual);
        if (arity !== found) {
            reports.report(Finding.difference(issueKIND02, syntax.span(site), syntax.span(binder), arity, found));
            return null;
        }
        const domain = types.bounds.binderDomain(this.declaration, index);
        if (!sameTypeId(domain, types.staticDomain(actual))) {
            reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
            return null;
        }
        return actual;
    }

    select(context: mut<Context>, node: NodeId, supplied: NodeId | null, reports: mut<Reports>): Selected | null {
        const syntax = context.bindings.syntax();
        const id = this.declaration;
        const owner = this.owner;
        const parameters = typeParameters(syntax, context.bindings.definition(id));
        if (parameters !== null && supplied === null) return unwritten(node);
        const expected: uint32 = parameters === null ? 0 : syntax.childCount(parameters);
        const count: uint32 = supplied === null ? 0 : syntax.childCount(supplied);
        if (count !== expected) {
            const declared = syntax.span(context.bindings.nameNode(id));
            reports.report(Finding.difference(issueSIG03, syntax.span(supplied ?? node), declared, expected, count));
            return null;
        }
        if (count === 0 && (owner === null || !context.headers.types().open(this.header.signature))) {
            return new Selected(id, owner, noArguments, this.header);
        }
        let actuals = new IdList<TypeRow>();
        if (parameters !== null && supplied !== null) {
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const argument = syntax.child(supplied, slot);
                const type = this.argument(context, slot, argument, syntax.child(parameters, slot), reports);
                if (type === null) return null;
                actuals.append(type);
            }
        }
        const site = syntax.span(node);
        const application = new Application(id, owner);
        const projection = application.bind(context.headers, actuals, site, reports);
        if (projection === null) return null;
        const signature = projection.signature(context.headers, this.header, site, reports);
        if (signature === null) return null;
        return new Selected(id, owner, projection.actuals(), signature);
    }
}
