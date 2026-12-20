import { DeclarationId, type ModuleId, type NameId, NodeId, ScopeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { isUint32, type mut, type uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

export class Bindings {
    private readonly owner: ModuleId;
    private readonly functions: Uint32Vector;
    private readonly names: Uint32Vector;
    private readonly blocks: Uint32Vector;
    private readonly heads: Uint32Vector;
    private readonly links: Uint32Vector;
    private readonly parameters: PairIndex;

    constructor(module: ModuleId, functions: Uint32Vector, names: Uint32Vector, blocks: Uint32Vector,
        heads: Uint32Vector, links: Uint32Vector, parameters: PairIndex) {
        this.owner = module;
        this.functions = functions;
        this.names = names;
        this.blocks = blocks;
        this.heads = heads;
        this.links = links;
        this.parameters = parameters;
    }

    module(): ModuleId { return this.owner; }
    moduleScope(): ScopeId { return new ScopeId(0); }
    count(): uint32 { return this.functions.count(); }

    declarationAt(position: uint32): DeclarationId {
        if (!isUint32(position) || position >= this.count()) throw new RangeError("Invalid declaration");
        return new DeclarationId(position);
    }

    functionNode(id: DeclarationId): NodeId { return new NodeId(this.functions.at(id.index())); }
    nameNode(id: DeclarationId): NodeId { return new NodeId(this.names.at(id.index())); }

    blockScope(id: DeclarationId): ScopeId {
        if (id.index() >= this.count()) throw new RangeError("No function at this position");
        return new ScopeId(id.index() + 1);
    }

    ownerOf(scope: ScopeId): DeclarationId | null {
        if (scope.index() === 0) return null;
        return this.declarationAt(scope.index() - 1);
    }

    blockNode(scope: ScopeId): NodeId {
        const owner = this.ownerOf(scope);
        if (owner === null) throw new Error("Module scope has no block");
        return new NodeId(this.blocks.at(owner.index()));
    }

    first(name: NameId): DeclarationId | null {
        const head = this.heads.at(name.index());
        return head === 0 ? null : this.declarationAt(head - 1);
    }

    next(id: DeclarationId): DeclarationId | null {
        const link = this.links.at(id.index());
        return link === 0 ? null : this.declarationAt(link - 1);
    }

    parameterPosition(scope: ScopeId, name: NameId): uint32 | null {
        const id = this.ownerOf(scope);
        return id === null ? null : this.parameters.lookup(this.functionNode(id).index(), name.index());
    }

    exported(syntax: Syntax, id: DeclarationId): boolean {
        if (syntax.unit().id().index() !== this.owner.index()) throw new Error("Wrong source module");
        return syntax.isExported(this.functionNode(id));
    }
}

export function bindModule(syntax: Syntax, reports: mut<Reports>): Bindings | null {
    if (reports.stopped()) return null;
    const root = syntax.root();
    const count = syntax.childCount(root);
    const functions = new Uint32Vector(count);
    const names = new Uint32Vector(count);
    const blocks = new Uint32Vector(count);
    const parameters = new PairIndex();
    const heads = new Uint32Vector(syntax.nameCount());
    const links = new Uint32Vector(count);
    for (let index: uint32 = 0; index < syntax.nameCount(); index += 1) heads.append(0);
    for (let position: uint32 = 0; position < count; position += 1) {
        const definition = syntax.child(root, position);
        const name = syntax.child(definition, 0);
        functions.append(definition.index());
        names.append(name.index());
        blocks.append(syntax.body(definition).index());
        links.append(0);
    }
    for (let position: uint32 = 1; position < syntax.count(); position += 1) {
        const signature = new NodeId(position);
        const kind = syntax.kind(signature);
        if (kind !== "Function" && kind !== "FunctionType") continue;
        for (let slot: uint32 = 0; slot < syntax.parameterCount(signature); slot += 1) {
            const binding = syntax.child(syntax.parameter(signature, slot), 0);
            const previous = parameters.insert(position, syntax.nameId(binding).index(), slot);
            if (previous !== null) {
                const first = syntax.child(syntax.parameter(signature, previous), 0);
                if (!reports.report(Finding.duplicate(syntax.span(binding), syntax.span(first)))) return null;
            }
        }
    }
    for (let end = count; end > 0; end -= 1) {
        const key = syntax.nameId(new NodeId(names.at(end - 1))).index();
        links.replace(end - 1, heads.at(key));
        heads.replace(key, end);
    }
    return new Bindings(syntax.unit().id(), functions, names, blocks, heads, links, parameters);
}
