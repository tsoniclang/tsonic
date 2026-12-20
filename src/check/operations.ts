import { ContextId, DeclarationId, EntryId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

export type UseKind = "Function" | "DefiningName" | "Annotation" | "Block";

export class CheckedBody {
    private readonly definition: uint32;
    private readonly site: uint32;
    private readonly block: uint32;
    private readonly local: uint32;
    private readonly signature: uint32;
    private readonly result: uint32;

    constructor(declaration: DeclarationId, site: NodeId, block: NodeId, scope: ScopeId,
        callable: TypeId, result: TypeId) {
        this.definition = declaration.index();
        this.site = site.index();
        this.block = block.index();
        this.local = scope.index();
        this.signature = callable.index();
        this.result = result.index();
    }

    declaration(): DeclarationId { return new DeclarationId(this.definition); }
    functionNode(): NodeId { return new NodeId(this.site); }
    body(): NodeId { return new NodeId(this.block); }
    scope(): ScopeId { return new ScopeId(this.local); }
    callableType(): TypeId { return new TypeId(this.signature); }
    resultType(): TypeId { return new TypeId(this.result); }
    exit(): "Normal" { return "Normal"; }
}

const declarationRole = 0;
const nameRole = 1;
const annotationRole = 2;
const blockRole = 3;

export class Bodies {
    private readonly rows: List<CheckedBody>;
    private readonly entries: List<uint32 | null>;
    private readonly declarations: Uint32Vector;
    private readonly roles: Uint32Vector;

    constructor(rows: List<CheckedBody>, entries: List<uint32 | null>, declarations: Uint32Vector, roles: Uint32Vector) {
        this.rows = rows;
        this.entries = entries;
        this.declarations = declarations;
        this.roles = roles;
    }

    count(): uint32 { return this.rows.count(); }
    entry(id: EntryId): CheckedBody { return this.rows.at(id.index()); }

    entryFor(declaration: DeclarationId): EntryId | null {
        const entry = this.entries.at(declaration.index());
        return entry === null ? null : new EntryId(entry);
    }

    contextFor(node: NodeId): ContextId | null {
        if (node.index() === 0) return null;
        const definition = this.declarations.at(node.index() - 1);
        const position = this.entries.at(definition);
        return position === null ? null : new ContextId(position);
    }

    useAt(node: NodeId, context: ContextId): UseKind | null {
        const owner = this.contextFor(node);
        if (owner === null || owner.index() !== context.index()) return null;
        switch (this.roles.at(node.index() - 1)) {
            case declarationRole: return "Function";
            case nameRole: return "DefiningName";
            case annotationRole: return "Annotation";
            case blockRole: return "Block";
            default: throw new Error("Unexpected use role");
        }
    }

    exitOf(scope: ScopeId, context: ContextId): CheckedBody | null {
        const body = this.rows.at(context.index());
        return body.scope().index() === scope.index() ? body : null;
    }
}

export class BodyBuilder {
    private rows: List<CheckedBody> | null = new List<CheckedBody>();
    private entries = new List<uint32 | null>();
    private declarations: Uint32Vector;
    private roles: Uint32Vector;

    constructor(nodes: uint32) {
        this.declarations = new Uint32Vector(nodes);
        this.roles = new Uint32Vector(nodes);
    }

    private associate(this: mut<BodyBuilder>, node: NodeId, role: uint32, declaration: DeclarationId): void {
        if (node.index() - 1 !== this.declarations.count()) throw new Error("Use outside syntax order");
        this.declarations.append(declaration.index());
        this.roles.append(role);
    }

    append(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, name: NodeId,
        annotation: NodeId, block: NodeId, body: CheckedBody | null): void {
        if (this.rows === null) throw new Error("Closed bodies");
        if (this.entries.count() !== declaration.index()) throw new Error("Body outside declaration order");
        this.entries.append(body === null ? null : this.rows.count());
        if (body !== null) this.rows.append(body);
        this.associate(definition, declarationRole, declaration);
        this.associate(name, nameRole, declaration);
        let type = annotation;
        this.associate(type, annotationRole, declaration);
        while (syntax.kind(type) === "GroupedType") {
            type = syntax.child(type, 0);
            this.associate(type, annotationRole, declaration);
        }
        this.associate(block, blockRole, declaration);
    }

    finish(this: mut<BodyBuilder>): Bodies {
        const rows = this.rows;
        if (rows === null) throw new Error("Closed bodies");
        this.rows = null;
        return new Bodies(rows, this.entries, this.declarations, this.roles);
    }
}
