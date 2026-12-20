import { ContextId, DeclarationId, EntryId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

export type UseKind = "Function" | "FunctionTemplate" | "DefiningName" | "Parameter" | "ParameterName" | "Annotation" | "Block"
    | "SignatureInput" | "SignatureName" | "TypeAlias" | "TypeName" | "TypeHead"
    | "TypeParameters" | "TypeParameter" | "TypeParameterName";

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

export class CheckedContext {
    readonly declaration: DeclarationId;
    readonly entry: EntryId | null;
    readonly body: CheckedBody | null;

    constructor(declaration: DeclarationId, body: CheckedBody | null, entry: EntryId | null) {
        this.declaration = declaration;
        this.body = body;
        this.entry = entry;
    }
}

export class Bodies {
    private readonly entries: Uint32Vector;
    private readonly contexts: List<CheckedContext | null>;
    private readonly declarations: Uint32Vector;
    private readonly roles: List<UseKind>;
    private readonly slots: Uint32Vector;

    constructor(entries: Uint32Vector, contexts: List<CheckedContext | null>, declarations: Uint32Vector,
        roles: List<UseKind>, slots: Uint32Vector) {
        this.entries = entries;
        this.contexts = contexts;
        this.declarations = declarations;
        this.roles = roles;
        this.slots = slots;
    }

    count(): uint32 { return this.entries.count(); }
    entry(id: EntryId): CheckedBody {
        const body = this.context(this.contextOf(id)).body;
        if (body === null) throw new Error("Missing executable body");
        return body;
    }

    contextCount(): uint32 { return this.contexts.count(); }

    context(id: ContextId): CheckedContext {
        const row = this.contexts.at(id.index());
        if (row === null) throw new Error("Unresolved context");
        return row;
    }

    contextOf(entry: EntryId): ContextId {
        return new ContextId(this.entries.at(entry.index()));
    }

    entryFor(declaration: DeclarationId): EntryId | null {
        return this.contexts.at(declaration.index())?.entry ?? null;
    }

    contextFor(node: NodeId): ContextId | null {
        if (node.index() === 0) return null;
        const definition = this.declarations.at(node.index() - 1);
        return this.contexts.at(definition) === null ? null : new ContextId(definition);
    }

    parameterAt(node: NodeId): uint32 | null {
        const slot = this.slots.at(node.index() - 1);
        return slot === 0 ? null : slot - 1;
    }

    useAt(node: NodeId, context: ContextId): UseKind | null {
        const owner = this.contextFor(node);
        if (owner === null || owner.index() !== context.index()) return null;
        return this.roles.at(node.index() - 1);
    }

    exitOf(scope: ScopeId, context: ContextId): CheckedBody | null {
        const body = this.context(context).body;
        return body !== null && body.scope().index() === scope.index() ? body : null;
    }
}

export class BodyBuilder {
    private entries: Uint32Vector | null;
    private contexts = new List<CheckedContext | null>();
    private declarations: Uint32Vector;
    private roles: List<UseKind>;
    private slots: Uint32Vector;

    constructor(nodes: uint32) {
        this.entries = new Uint32Vector(nodes);
        this.declarations = new Uint32Vector(nodes);
        this.roles = new List<UseKind>();
        this.slots = new Uint32Vector(nodes);
    }

    private associate(this: mut<BodyBuilder>, node: NodeId, role: UseKind, declaration: DeclarationId,
        slot: uint32 | null): void {
        if (node.index() - 1 !== this.declarations.count()) throw new Error("Use outside syntax order");
        this.declarations.append(declaration.index());
        this.roles.append(role);
        this.slots.append(slot === null ? 0 : slot + 1);
    }

    private annotation(this: mut<BodyBuilder>, syntax: Syntax, start: NodeId, end: uint32,
        declaration: DeclarationId, slot: uint32 | null): void {
        for (let index = start.index(); index < end; index += 1) {
            const type = new NodeId(index);
            const kind = syntax.kind(type);
            if (kind === "TypeName" || kind === "TypeHead") this.associate(type, kind, declaration, slot);
            else if (kind === "SignatureInput") this.associate(type, "SignatureInput", declaration, slot);
            else if (kind === "BindingName") this.associate(type, "SignatureName", declaration, slot);
            else this.associate(type, "Annotation", declaration, slot);
        }
    }

    private head(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        kind: "TypeAlias" | "Function" | "FunctionTemplate"): void {
        this.associate(definition, kind, declaration, null);
        this.associate(syntax.child(definition, 0), "DefiningName", declaration, null);
        const list = syntax.typeParameters(definition);
        if (list !== null) {
            this.associate(list, "TypeParameters", declaration, null);
            for (let position: uint32 = 0; position < syntax.childCount(list); position += 1) {
                const binder = syntax.child(list, position);
                this.associate(binder, "TypeParameter", declaration, null);
                this.associate(syntax.child(binder, 0), "TypeParameterName", declaration, null);
            }
        }
    }

    alias(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32,
        valid: boolean): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Alias outside declaration order");
        this.contexts.append(valid ? new CheckedContext(declaration, null, null) : null);
        this.head(syntax, declaration, definition, "TypeAlias");
        this.annotation(syntax, syntax.aliasTarget(definition), end, declaration, null);
    }

    append(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId, block: NodeId, body: CheckedBody | null): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Body outside declaration order");
        const template = syntax.typeParameterCount(definition) !== 0;
        const entry = body === null || template ? null : new EntryId(this.entries.count());
        this.contexts.append(body === null ? null : new CheckedContext(declaration, body, entry));
        if (entry !== null) this.entries.append(declaration.index());
        this.head(syntax, declaration, definition, template ? "FunctionTemplate" : "Function");
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const parameter = syntax.parameter(definition, slot);
            this.associate(parameter, "Parameter", declaration, slot);
            this.associate(syntax.child(parameter, 0), "ParameterName", declaration, slot);
            const end = slot + 1 === syntax.parameterCount(definition) ? annotation : syntax.parameter(definition, slot + 1);
            this.annotation(syntax, syntax.child(parameter, 1), end.index(), declaration, slot);
        }
        this.annotation(syntax, annotation, block.index(), declaration, null);
        this.associate(block, "Block", declaration, null);
    }

    finish(this: mut<BodyBuilder>): Bodies {
        const entries = this.entries;
        if (entries === null) throw new Error("Closed bodies");
        this.entries = null;
        return new Bodies(entries, this.contexts, this.declarations, this.roles, this.slots);
    }
}
