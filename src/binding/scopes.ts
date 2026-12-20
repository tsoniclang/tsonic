import { DeclarationId, type ModuleId, type NameId, NodeId, ScopeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { isUint32, type mut, type uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

class Family {
    readonly first: uint32;
    duplicated = false;

    constructor(first: uint32) {
        this.first = first;
    }
}

export class Bindings {
    private readonly owner: ModuleId;
    private readonly functions: Uint32Vector;
    private readonly names: Uint32Vector;
    private readonly blocks: Uint32Vector;
    private readonly families: List<Family>;

    constructor(module: ModuleId, functions: Uint32Vector, names: Uint32Vector, blocks: Uint32Vector,
        families: List<Family>) {
        this.owner = module;
        this.functions = functions;
        this.names = names;
        this.blocks = blocks;
        this.families = families;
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

    first(name: NameId): DeclarationId {
        return this.declarationAt(this.families.at(name.index()).first);
    }

    duplicated(name: NameId): boolean { return this.families.at(name.index()).duplicated; }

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
    const families = new List<Family>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const definition = syntax.child(root, position);
        const name = syntax.child(definition, 0);
        const familyIndex = syntax.nameId(name).index();
        if (familyIndex === families.count()) {
            families.append(new Family(position));
        } else {
            const family = families.at(familyIndex);
            const first = new NodeId(names.at(family.first));
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return null;
            family.duplicated = true;
        }
        functions.append(definition.index());
        names.append(name.index());
        blocks.append(syntax.child(definition, 2).index());
    }
    return new Bindings(syntax.unit().id(), functions, names, blocks, families);
}
