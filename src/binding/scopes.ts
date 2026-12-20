import { DeclarationId, type NameId, NodeId, ScopeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { isUint32, type mut, type uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

export class TypeBinding {
    readonly owner: DeclarationId;
    readonly site: NodeId;
    readonly position: uint32 | null;

    constructor(owner: DeclarationId, site: NodeId, position: uint32 | null) {
        this.owner = owner;
        this.site = site;
        this.position = position;
    }
}

export class ValueBinding {
    readonly kind: "Parameter" | "Family" | "Absence";
    private readonly position: uint32;

    private constructor(kind: "Parameter" | "Family" | "Absence", position: uint32) {
        this.kind = kind;
        this.position = position;
    }

    static parameter(slot: uint32): ValueBinding { return new ValueBinding("Parameter", slot); }
    static family(first: DeclarationId): ValueBinding { return new ValueBinding("Family", first.index()); }
    static absence(): ValueBinding { return new ValueBinding("Absence", 0); }

    parameterPosition(): uint32 {
        if (this.kind !== "Parameter") throw new Error("Not a parameter");
        return this.position;
    }

    first(): DeclarationId {
        if (this.kind !== "Family") throw new Error("Not a function family");
        return new DeclarationId(this.position);
    }
}

class BindingRows {
    readonly syntax: Syntax;
    names: Uint32Vector;
    scopes: Uint32Vector;
    blocks: Uint32Vector;
    owners: Uint32Vector;
    heads: Uint32Vector;
    links: Uint32Vector;
    typeBindings: Uint32Vector;
    types = new List<TypeBinding>();
    parameters = new PairIndex();

    constructor(syntax: Syntax) {
        const count = syntax.definitionCount();
        this.syntax = syntax;
        this.names = new Uint32Vector(count);
        this.scopes = new Uint32Vector(count);
        this.blocks = new Uint32Vector(count);
        this.owners = new Uint32Vector(count);
        this.links = new Uint32Vector(count);
        this.heads = new Uint32Vector(syntax.nameCount());
        this.typeBindings = new Uint32Vector(syntax.count());
        for (let index: uint32 = 0; index < syntax.nameCount(); index += 1) {
            this.heads.append(0);
        }
    }
}

export class Bindings {
    private readonly rows: BindingRows;

    constructor(rows: BindingRows) { this.rows = rows; }

    moduleScope(id: DeclarationId): ScopeId {
        return new ScopeId(this.rows.syntax.fileOf(this.definition(id)).position);
    }

    scopeCount(): uint32 { return this.rows.owners.count() + this.rows.syntax.fileCount(); }
    count(): uint32 { return this.rows.syntax.definitionCount(); }

    declarationAt(position: uint32): DeclarationId {
        if (!isUint32(position) || position >= this.count()) throw new RangeError("Invalid declaration");
        return new DeclarationId(position);
    }

    definition(id: DeclarationId): NodeId { return this.rows.syntax.definition(id.index()); }
    nameNode(id: DeclarationId): NodeId { return new NodeId(this.rows.names.at(id.index())); }

    extent(id: DeclarationId): uint32 {
        const syntax = this.rows.syntax;
        const end = syntax.fileOf(this.definition(id)).end();
        const next = id.index() + 1;
        if (next === this.count()) return end;
        const start = syntax.definition(next).index();
        return start < end ? start : end;
    }

    blockScope(id: DeclarationId): ScopeId {
        const position = this.rows.scopes.at(id.index());
        if (position === 0) throw new RangeError("Not a function");
        return new ScopeId(position);
    }

    ownerOf(scope: ScopeId): DeclarationId | null {
        if (scope.index() < this.rows.syntax.fileCount()) return null;
        return this.declarationAt(this.rows.owners.at(scope.index() - this.rows.syntax.fileCount()));
    }

    blockNode(scope: ScopeId): NodeId {
        if (scope.index() < this.rows.syntax.fileCount()) throw new Error("Module scope has no block");
        return new NodeId(this.rows.blocks.at(scope.index() - this.rows.syntax.fileCount()));
    }

    first(name: NameId): DeclarationId | null {
        const head = this.rows.heads.at(name.index());
        return head === 0 ? null : this.declarationAt(head - 1);
    }

    next(id: DeclarationId): DeclarationId | null {
        const link = this.rows.links.at(id.index());
        return link === 0 ? null : this.declarationAt(link - 1);
    }

    typeBinding(site: NodeId): TypeBinding | null {
        const row = this.rows.typeBindings.at(site.index());
        return row === 0 ? null : this.rows.types.at(row - 1);
    }

    parameterPosition(scope: ScopeId, name: NameId): uint32 | null {
        const id = this.ownerOf(scope);
        return id === null ? null : this.rows.parameters.lookup(this.definition(id).index(), name.index());
    }

    value(syntax: Syntax, scope: ScopeId, node: NodeId): ValueBinding | null {
        const owner = this.ownerOf(scope);
        if (syntax !== this.rows.syntax || owner === null || syntax.kind(node) !== "ValueName"
            || node.index() <= this.definition(owner).index() || node.index() >= this.extent(owner)) {
            throw new Error("Expected value in this module");
        }
        const name = syntax.nameId(node);
        const position = this.parameterPosition(scope, name);
        if (position !== null) return ValueBinding.parameter(position);
        const first = this.first(name);
        if (first !== null) return ValueBinding.family(first);
        return syntax.spelling(node) === "undefined" ? ValueBinding.absence() : null;
    }

    exported(syntax: Syntax, id: DeclarationId): boolean {
        if (syntax !== this.rows.syntax) throw new Error("Wrong source module");
        return syntax.isExported(this.definition(id));
    }
}

function heads(syntax: Syntax, rows: mut<BindingRows>, aliases: mut<Uint32Vector>, reports: mut<Reports>): boolean {
    const count = syntax.definitionCount();
    for (let position: uint32 = 0; position < count; position += 1) {
        const definition = syntax.definition(position);
        const name = syntax.child(definition, 0);
        rows.names.append(name.index());
        rows.links.append(0);
        if (syntax.kind(definition) === "TypeAlias") {
            rows.scopes.append(0);
            const key = syntax.nameId(name).index();
            const previous = aliases.at(key);
            if (previous === 0) {
                rows.types.append(new TypeBinding(new DeclarationId(position), definition, null));
                aliases.replace(key, rows.types.count());
            } else {
                const first = syntax.child(rows.types.at(previous - 1).site, 0);
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
            }
        } else {
            rows.owners.append(position);
            rows.scopes.append(syntax.fileCount() + rows.owners.count() - 1);
            rows.blocks.append(syntax.body(definition).index());
        }
    }
    for (let end = count; end > 0; end -= 1) {
        if (rows.scopes.at(end - 1) === 0) continue;
        const key = syntax.nameId(new NodeId(rows.names.at(end - 1))).index();
        rows.links.replace(end - 1, rows.heads.at(key));
        rows.heads.replace(key, end);
    }
    return true;
}

function bindParameters(syntax: Syntax, rows: mut<BindingRows>, declaration: DeclarationId, list: NodeId,
    variables: mut<Uint32Vector>, reports: mut<Reports>): boolean {
    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
        const site = syntax.child(list, slot);
        const name = syntax.child(site, 0);
        const key = syntax.nameId(name).index();
        const prior = variables.at(key);
        if (prior !== 0 && rows.types.at(prior - 1).owner.index() === declaration.index()) {
            const first = syntax.child(rows.types.at(prior - 1).site, 0);
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
            continue;
        }
        rows.types.append(new TypeBinding(declaration, site, slot));
        variables.replace(key, rows.types.count());
    }
    return true;
}

export function bindProject(syntax: Syntax, reports: mut<Reports>): Bindings | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass("binding", reports)) return null;
    const rows = new BindingRows(syntax);
    const aliases = new Uint32Vector(syntax.nameCount());
    const variables = new Uint32Vector(syntax.nameCount());
    for (let index: uint32 = 0; index < syntax.nameCount(); index += 1) {
        aliases.append(0);
        variables.append(0);
    }
    if (!heads(syntax, rows, aliases, reports)) return null;
    let next: uint32 = 0;
    for (let position: uint32 = 0; position < syntax.count(); position += 1) {
        const node = new NodeId(position);
        const kind = syntax.kind(node);
        if (next < syntax.definitionCount() && syntax.definition(next).index() === position) {
            const list = syntax.typeParameters(node);
            if (list !== null && !bindParameters(syntax, rows, new DeclarationId(next), list, variables, reports)) return null;
            next += 1;
        }
        if (kind === "TypeName" || kind === "TypeHead") {
            const name = syntax.nameId(node).index();
            const local = variables.at(name);
            const target = local !== 0 && rows.types.at(local - 1).owner.index() === next - 1 ? local : aliases.at(name);
            rows.typeBindings.append(target);
            if (target === 0 && !reports.report(Finding.missingType(syntax.span(node), syntax.spelling(node)))) return null;
        } else {
            rows.typeBindings.append(0);
        }
        if (kind !== "Function" && kind !== "FunctionType") continue;
        for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
            const binding = syntax.child(syntax.parameter(node, slot), 0);
            const previous = rows.parameters.insert(position, syntax.nameId(binding).index(), slot);
            if (previous !== null) {
                const first = syntax.child(syntax.parameter(node, previous), 0);
                if (!reports.report(Finding.duplicate(syntax.span(binding), syntax.span(first)))) return null;
            }
        }
    }
    return new Bindings(rows);
}
