import { Constructor, Contract, Field, ModuleConstant, OperatorKey, Routine, TypeAlias } from "../syntax/declaration.js";
import { PartName } from "../syntax/parts.js";
import { Identifier } from "../syntax/production.js";
import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { findUnits, sliceUnits, unitLength } from "../platform/strings.js";
import type { NameId, NodeId } from "../syntax/node.js";
import { Block, ForEach, ForLoop } from "../syntax/statement.js";
import type { Syntax } from "../syntax/tree.js";

export class Declaration implements ImplicitlyCopyable {
    readonly definition: NodeId;
    readonly name: NodeId;
    readonly parent: Id<Declaration> | null;
    readonly end: uint32;

    constructor(definition: NodeId, name: NodeId, parent: Id<Declaration> | null, end: uint32) {
        this.definition = definition;
        this.name = name;
        this.parent = parent;
        this.end = end;
    }
}

export type DeclarationId = Id<Declaration>;
export type DeclarationList = IdList<Declaration>;

export class Scope implements ImplicitlyCopyable {
    readonly root: NodeId;
    readonly owner: DeclarationId | null;
    readonly parent: Id<Scope> | null;

    constructor(root: NodeId, owner: DeclarationId | null, parent: Id<Scope> | null) {
        this.root = root;
        this.owner = owner;
        this.parent = parent;
    }
}

export type ScopeId = Id<Scope>;

export class Scopes {
    private rows: Arena<Scope>;
    private active: IdList<Scope>;
    private locations: IdList<Scope>;

    constructor(syntax: Syntax) {
        this.rows = new Arena<Scope>();
        this.active = new IdList<Scope>();
        this.locations = new IdList<Scope>();
        // Module scopes occupy the file prefix, including empty files.
        for (let file: uint32 = 0; file < syntax.fileCount(); file += 1) {
            this.rows.add(new Scope(syntax.file(file).root(), null, null));
        }
    }

    count(): uint32 { return this.rows.count(); }
    row(id: ScopeId): Scope { return this.rows.at(id); }
    at(node: NodeId): ScopeId { return this.locations.at(node.position); }

    visit(this: mut<Scopes>, syntax: Syntax, node: NodeId, declarations: uint32): void {
        while (this.active.count() > 0) {
            const last = this.active.at(this.active.count() - 1);
            if (syntax.subtreeEnd(this.rows.at(last).root) > node.position) break;
            this.active.pop();
        }
        const parent = this.active.count() > 0 ? this.active.at(this.active.count() - 1)
            : new Id<Scope>(syntax.fileOf(node).position);
        const data = syntax.production(node);
        if (is<Block>(data) || is<ForLoop>(data) || is<ForEach>(data)) {
            const owner = new Id<Declaration>(declarations - 1);
            const scope = this.rows.add(new Scope(node, owner, parent));
            this.active.append(scope);
            this.locations.append(scope);
        } else this.locations.append(parent);
    }
}

export function nameId(syntax: Syntax, node: NodeId): NameId {
    const data = syntax.production(node);
    if (!is<Identifier>(data)) throw new Error("Expected name");
    return syntax.nameId(node, data);
}

export function spelling(syntax: Syntax, node: NodeId): string {
    const data = syntax.production(node);
    if (!is<Identifier>(data)) throw new Error("Expected name");
    return syntax.spelling(node, data);
}

export function definitionName(syntax: Syntax, node: NodeId): NodeId {
    const data = syntax.production(node);
    if (is<Contract>(data)) return data.header.name.of(node);
    if (is<TypeAlias>(data)) return data.name.of(node);
    if (is<ModuleConstant>(data)) return data.name.of(node);
    if (is<PartName>(data)) return data.name.of(node);
    if (is<Field>(data)) return data.name.of(node);
    if (is<Constructor>(data)) return data.name.of(node);
    if (!is<Routine>(data)) throw new Error("Expected declaration");
    const name = data.name.of(node);
    const key = syntax.production(name);
    return is<OperatorKey>(key) ? key.name.of(name) : name;
}

export function exported(syntax: Syntax, node: NodeId): boolean {
    const whole = syntax.patternOf(node);
    const data = syntax.production(whole === null ? node : syntax.definition(whole));
    if (is<Routine>(data)) return data.modifiers.exported;
    if (is<ModuleConstant>(data)) return data.exported;
    if (is<Contract>(data)) return data.exported;
    if (is<TypeAlias>(data)) return data.exported;
    return false;
}

// `n.File` in the place of a type or after `new` is one name with a point in it.
export class PointedName implements ImplicitlyCopyable {
    readonly space: string;
    readonly name: string;

    constructor(space: string, name: string) {
        this.space = space;
        this.name = name;
    }
}

export function pointed(label: string): PointedName | null {
    const point: uint32 | null = findUnits(label, ".", 0);
    if (point === null) return null;
    const space = sliceUnits(label, 0, point);
    const name = sliceUnits(label, point + 1, unitLength(label));
    return space === null || name === null ? null : new PointedName(space, name);
}
