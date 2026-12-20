import { ContextId, DeclarationId, EntryId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

export type UseKind = "Function" | "DefiningName" | "Parameter" | "ParameterName" | "Annotation" | "Block"
    | "SignatureInput" | "SignatureName" | "TypeAlias" | "TypeName";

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
const parameterRole = 4;
const parameterNameRole = 5;
const signatureInputRole = 6;
const signatureNameRole = 7;
const aliasRole = 8;
const typeNameRole = 9;

export class CheckedContext {
    readonly declaration: DeclarationId;
    readonly entry: EntryId | null;

    constructor(declaration: DeclarationId, entry: EntryId | null) {
        this.declaration = declaration;
        this.entry = entry;
    }
}

export class Bodies {
    private readonly rows: List<CheckedBody>;
    private readonly contexts: List<CheckedContext | null>;
    private readonly declarations: Uint32Vector;
    private readonly roles: Uint32Vector;
    private readonly slots: Uint32Vector;

    constructor(rows: List<CheckedBody>, contexts: List<CheckedContext | null>, declarations: Uint32Vector,
        roles: Uint32Vector, slots: Uint32Vector) {
        this.rows = rows;
        this.contexts = contexts;
        this.declarations = declarations;
        this.roles = roles;
        this.slots = slots;
    }

    count(): uint32 { return this.rows.count(); }
    entry(id: EntryId): CheckedBody { return this.rows.at(id.index()); }

    contextCount(): uint32 { return this.contexts.count(); }

    context(id: ContextId): CheckedContext {
        const row = this.contexts.at(id.index());
        if (row === null) throw new Error("Unresolved context");
        return row;
    }

    contextOf(entry: EntryId): ContextId {
        return new ContextId(this.entry(entry).declaration().index());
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
        switch (this.roles.at(node.index() - 1)) {
            case aliasRole: return "TypeAlias";
            case typeNameRole: return "TypeName";
            case declarationRole: return "Function";
            case nameRole: return "DefiningName";
            case parameterRole: return "Parameter";
            case parameterNameRole: return "ParameterName";
            case annotationRole: return "Annotation";
            case signatureInputRole: return "SignatureInput";
            case signatureNameRole: return "SignatureName";
            case blockRole: return "Block";
            default: throw new Error("Unexpected use role");
        }
    }

    exitOf(scope: ScopeId, context: ContextId): CheckedBody | null {
        const entry = this.context(context).entry;
        if (entry === null) return null;
        const body = this.entry(entry);
        return body.scope().index() === scope.index() ? body : null;
    }
}

export class BodyBuilder {
    private rows: List<CheckedBody> | null = new List<CheckedBody>();
    private contexts = new List<CheckedContext | null>();
    private declarations: Uint32Vector;
    private roles: Uint32Vector;
    private slots: Uint32Vector;

    constructor(nodes: uint32) {
        this.declarations = new Uint32Vector(nodes);
        this.roles = new Uint32Vector(nodes);
        this.slots = new Uint32Vector(nodes);
    }

    private associate(this: mut<BodyBuilder>, node: NodeId, role: uint32, declaration: DeclarationId,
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
            if (kind === "TypeName") this.associate(type, typeNameRole, declaration, slot);
            else if (kind === "SignatureInput") this.associate(type, signatureInputRole, declaration, slot);
            else if (kind === "BindingName") this.associate(type, signatureNameRole, declaration, slot);
            else this.associate(type, annotationRole, declaration, slot);
        }
    }

    alias(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32,
        valid: boolean): void {
        if (this.rows === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Alias outside declaration order");
        this.contexts.append(valid ? new CheckedContext(declaration, null) : null);
        this.associate(definition, aliasRole, declaration, null);
        this.associate(syntax.child(definition, 0), nameRole, declaration, null);
        this.annotation(syntax, syntax.child(definition, 1), end, declaration, null);
    }

    append(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, name: NodeId,
        annotation: NodeId, block: NodeId, body: CheckedBody | null): void {
        if (this.rows === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Body outside declaration order");
        this.contexts.append(body === null ? null : new CheckedContext(declaration, new EntryId(this.rows.count())));
        if (body !== null) this.rows.append(body);
        this.associate(definition, declarationRole, declaration, null);
        this.associate(name, nameRole, declaration, null);
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const parameter = syntax.parameter(definition, slot);
            this.associate(parameter, parameterRole, declaration, slot);
            this.associate(syntax.child(parameter, 0), parameterNameRole, declaration, slot);
            const end = slot + 1 === syntax.parameterCount(definition) ? annotation : syntax.parameter(definition, slot + 1);
            this.annotation(syntax, syntax.child(parameter, 1), end.index(), declaration, slot);
        }
        this.annotation(syntax, annotation, block.index(), declaration, null);
        this.associate(block, blockRole, declaration, null);
    }

    finish(this: mut<BodyBuilder>): Bodies {
        const rows = this.rows;
        if (rows === null) throw new Error("Closed bodies");
        this.rows = null;
        return new Bodies(rows, this.contexts, this.declarations, this.roles, this.slots);
    }
}
