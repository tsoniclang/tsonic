import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Table } from "../base/table.js";
import { issueBIND01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { Siblings } from "../syntax/children.js";
import { Constructor, Contract, Routine, TypeAlias } from "../syntax/declaration.js";
import { routineStaticMethod } from "../syntax/declaration-roles.js";
import { Arrow } from "../syntax/expression.js";
import type { NameId, Node, NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { FunctionType, TypeApplication, TypeParameter } from "../syntax/type-syntax.js";
import type { CoreDeclaration } from "./core.js";
import { nameId, type DeclarationId } from "./declaration.js";
import { DeclaredType, LocalValue, StaticInput, TypeBinder, type InputSource, type TypeTarget } from "./symbol.js";

export function typeParameters(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<Contract>(data)) return data.header.parameters === null ? null : data.header.parameters.of(node);
    if (is<Routine>(data)) {
        const list = data.parameters.typeParameters;
        return list === null ? null : list.of(node);
    }
    if (is<TypeAlias>(data) && data.parameters !== null) return data.parameters.of(node);
    return null;
}

export function typeParameterCount(syntax: Syntax, node: NodeId): uint32 {
    const list = typeParameters(syntax, node);
    return list === null ? 0 : syntax.childCount(list);
}

export function parameters(syntax: Syntax, node: NodeId): Siblings | null {
    const data = syntax.production(node);
    if (is<Constructor>(data)) return data.parameters;
    if (is<Routine>(data)) return data.parameters.inputs;
    if (is<Arrow>(data)) return data.parameters;
    if (is<FunctionType>(data)) return data.parameters;
    return null;
}

function boundOf(syntax: Syntax, binder: NodeId): NodeId | null {
    const data = syntax.production(binder);
    if (!is<TypeParameter>(data) || data.bounds.count !== 1) return null;
    return syntax.child(binder, data.bounds.first);
}

export function headOf(syntax: Syntax, bound: NodeId): NodeId {
    const data = syntax.production(bound);
    return is<TypeApplication>(data) ? data.head.of(bound) : bound;
}

// A type argument can name a value. Its formal parameter may be declared
// later in the file, so retain both answers until all bounds have been read.
export class Inputs {
    types: Table<Node, TypeTarget | null>;
    parameters: PairIndex;
    origins: PairIndex;
    private variables: PairIndex;
    private binders: List<TypeBinder>;
    private candidates: PairIndex;
    private locals: PairIndex;
    private sources: List<InputSource>;
    private formals: PairIndex;
    private extents: PairIndex;
    private wildcards: PairIndex;

    constructor() {
        this.types = new Table<Node, TypeTarget | null>();
        this.parameters = new PairIndex();
        this.origins = new PairIndex();
        this.variables = new PairIndex();
        this.binders = createList<TypeBinder>();
        this.candidates = new PairIndex();
        this.locals = new PairIndex();
        this.sources = createList<InputSource>();
        this.formals = new PairIndex();
        this.extents = new PairIndex();
        this.wildcards = new PairIndex();
    }

    declare(this: mut<Inputs>, syntax: Syntax, owner: DeclarationId, list: NodeId, reports: mut<Reports>): boolean {
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const site = syntax.child(list, slot);
            const name = syntax.child(site, 0);
            const key = nameId(syntax, name);
            const prior = this.variables.insert(owner.position, key.position, rowCount(this.binders));
            if (prior === null) appendRow(this.binders, new TypeBinder(new DeclaredType(owner, site), slot));
            else {
                const first = syntax.child(rowAt(this.binders, prior).declaration.site, 0);
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
            }
        }
        return true;
    }

    variable(syntax: Syntax, owner: DeclarationId, name: NameId): TypeBinder | null {
        const local = this.variables.lookup(owner.position, name.position);
        if (local !== null) return rowAt(this.binders, local);
        const parent = syntax.containingDeclaration(owner.position);
        if (parent === null) return null;
        const member = syntax.production(syntax.definition(owner.position));
        if (is<Routine>(member) && member.modifiers.role.same(routineStaticMethod)) return null;
        const outer = this.variables.lookup(parent, name.position);
        return outer === null ? null : rowAt(this.binders, outer);
    }

    staticBound(syntax: Syntax, binder: NodeId): NodeId | null {
        const bound = boundOf(syntax, binder);
        if (bound === null) return null;
        const head = headOf(syntax, bound);
        if (head.position >= this.types.count()) return null;
        const type = this.types.at(head);
        return is<CoreDeclaration>(type) && type.isComptimeOperation() ? bound : null;
    }

    staticParameter(syntax: Syntax, owner: DeclarationId, name: NameId): DeclaredType | null {
        const variable = this.variable(syntax, owner, name);
        if (variable === null || this.staticBound(syntax, variable.declaration.site) === null) return null;
        return variable.declaration;
    }

    hidesConstant(syntax: Syntax, owner: DeclarationId, name: NameId): boolean {
        const variable = this.variable(syntax, owner, name);
        if (variable === null) return false;
        const site = variable.declaration.site;
        const bound = boundOf(syntax, site);
        return bound !== null && (headOf(syntax, bound).position >= this.types.count() || this.staticBound(syntax, site) !== null);
    }

    valueParameter(syntax: Syntax, owner: DeclarationId, name: NameId): NodeId | null {
        const definition = syntax.definition(owner.position);
        const slot = this.parameters.lookup(definition.position, name.position);
        const list = parameters(syntax, definition);
        if (slot !== null && list !== null) return syntax.child(definition, list.first + slot);
        const input = this.staticParameter(syntax, owner, name);
        return input !== null && input.owner.same(owner) ? input.site : null;
    }

    markWildcard(this: mut<Inputs>, site: NodeId, call: NodeId): void {
        this.wildcards.insert(site.position, 0, call.position);
    }

    wildcard(site: NodeId): NodeId | null {
        const call = this.wildcards.lookup(site.position, 0);
        return call === null ? null : new Id<Node>(call);
    }

    add(this: mut<Inputs>, site: NodeId, source: InputSource, binder: NodeId | null): void {
        if (binder !== null) this.formals.insert(site.position, 0, binder.position);
        if (is<LocalValue>(source)) this.locals.insert(source.site.position, 0, 0);
        this.candidates.insert(site.position, 0, rowCount(this.sources));
        appendRow(this.sources, source);
    }

    markExtent(this: mut<Inputs>, site: NodeId): void { this.extents.insert(site.position, 0, site.position); }
    extent(site: NodeId): boolean { return this.extents.lookup(site.position, 0) !== null; }
    pending(site: NodeId): boolean { return this.formals.lookup(site.position, 0) !== null; }

    local(site: NodeId): boolean { return this.locals.lookup(site.position, 0) !== null; }

    hasCandidates(): boolean {
        return this.candidates.count() !== 0 && (this.formals.count() !== 0 || this.extents.count() !== 0);
    }

    staticInput(syntax: Syntax, site: NodeId): StaticInput | null {
        if (this.extent(site)) return this.candidates.lookup(site.position, 0) === null ? null : new StaticInput(null);
        const target = this.formals.lookup(site.position, 0);
        if (target === null) return null;
        const binder = new Id<Node>(target);
        return this.staticBound(syntax, binder) === null ? null : new StaticInput(binder);
    }

    source(syntax: Syntax, site: NodeId): InputSource | null {
        const index = this.candidates.lookup(site.position, 0);
        if (index === null || (this.pending(site) && this.staticInput(syntax, site) === null)) return null;
        return rowAt(this.sources, index);
    }
}
