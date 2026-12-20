import { ContextId, DeclarationId, EntryId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import { isUint32, type mut, type uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { Substitutions } from "../types/substitution.js";
import type { Syntax } from "../syntax/tree.js";
import type { Action, DeclarationUse, ExitKind, HeaderUse, UseKind } from "./operations.js";

class Sites {
    private headers = new List<HeaderUse | null>();
    private details: Uint32Vector;
    private actions = new List<Action>();
    private payloads: PairIndex | null = null;

    constructor(nodes: uint32) { this.details = new Uint32Vector(nodes); }

    add(this: mut<Sites>, header: HeaderUse | null, slot: uint32 | null): void {
        this.headers.append(header);
        this.details.append(slot === null ? 0 : slot + 1);
    }

    decide(this: mut<Sites>, node: NodeId, action: Action): void {
        const index = node.index();
        if (this.headers.at(index) !== null || this.details.at(index) !== 0) throw new Error("Unexpected body decision");
        this.actions.append(action);
        this.details.replace(index, this.actions.count());
    }

    action(node: NodeId): Action | null {
        const index = node.index();
        if (this.headers.at(index) !== null) return null;
        const slot = this.details.at(index);
        return slot === 0 ? null : this.actions.at(slot - 1);
    }

    parameterAt(node: NodeId): uint32 | null {
        if (this.headers.at(node.index()) === null) {
            const action = this.action(node);
            if (action === null || (action.kind !== "ParameterRead" && action.kind !== "ParameterCopy"
                && action.kind !== "ParameterPlace" && action.kind !== "ReplaceParameter")) return null;
            return action.parameter;
        }
        const slot = this.details.at(node.index());
        return slot === 0 ? null : slot - 1;
    }

    takePayload(this: mut<Sites>, argument: NodeId): void {
        if (this.payloads === null) this.payloads = new PairIndex();
        if (this.payloads.insert(argument.index(), 0, 0) !== null) throw new Error("Repeated payload grant");
    }

    takesPayload(argument: NodeId): boolean {
        return this.payloads !== null && this.payloads.lookup(argument.index(), 0) !== null;
    }

    role(node: NodeId): UseKind | null {
        return this.headers.at(node.index()) ?? this.action(node)?.kind ?? null;
    }
}

export class Completion {
    readonly kind: ExitKind;
    readonly source: NodeId;

    constructor(kind: ExitKind, source: NodeId) {
        this.kind = kind;
        this.source = source;
    }
}

export class ScopeExits {
    readonly block: NodeId;
    readonly first: uint32;
    readonly after: uint32;
    readonly normal: boolean;
    private readonly terminals: List<Completion>;

    constructor(block: NodeId, first: uint32, terminals: List<Completion>, normal: boolean) {
        this.block = block;
        this.first = first;
        this.after = terminals.count();
        this.normal = normal;
        this.terminals = terminals;
    }

    exitCount(): uint32 { return this.after - this.first + (this.normal ? 1 : 0); }

    exit(position: uint32): Completion {
        if (!isUint32(position) || position >= this.exitCount()) throw new RangeError("Invalid exit");
        const index = this.first + position;
        return index === this.after ? new Completion("Normal", this.block) : this.terminals.at(index);
    }
}

export class CheckedBody {
    private readonly definition: uint32;
    private readonly site: uint32;
    private readonly local: uint32;
    private readonly signature: uint32;
    private readonly result: uint32;
    private readonly ranges: List<ScopeExits | null>;

    constructor(declaration: DeclarationId, site: NodeId, scope: ScopeId,
        callable: TypeId, result: TypeId, ranges: List<ScopeExits | null>) {
        this.ranges = ranges;
        this.definition = declaration.index();
        this.site = site.index();
        this.local = scope.index();
        this.signature = callable.index();
        this.result = result.index();
    }

    declaration(): DeclarationId { return new DeclarationId(this.definition); }
    functionNode(): NodeId { return new NodeId(this.site); }
    body(): NodeId { return this.root().block; }
    scope(): ScopeId { return new ScopeId(this.local); }
    callableType(): TypeId { return new TypeId(this.signature); }
    resultType(): TypeId { return new TypeId(this.result); }
    scopeCount(): uint32 { return this.ranges.count(); }

    root(): ScopeExits {
        const root = this.ranges.at(0);
        if (root === null) throw new Error("Missing body exits");
        return root;
    }

    exits(scope: ScopeId): ScopeExits | null {
        if (scope.index() < this.local) return null;
        const slot = scope.index() - this.local;
        return slot < this.ranges.count() ? this.ranges.at(slot) : null;
    }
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
    private readonly sites: Sites;

    constructor(entries: Uint32Vector, contexts: List<CheckedContext | null>, declarations: Uint32Vector,
        sites: Sites) {
        this.entries = entries;
        this.contexts = contexts;
        this.declarations = declarations;
        this.sites = sites;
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
        const occurrence = this.declarations.at(node.index());
        if (occurrence === 0 || this.contexts.at(occurrence - 1) === null) return null;
        return new ContextId(occurrence - 1);
    }

    parameterAt(node: NodeId): uint32 | null { return this.sites.parameterAt(node); }
    takesPayload(argument: NodeId): boolean { return this.sites.takesPayload(argument); }
    actionAt(node: NodeId): Action | null { return this.sites.action(node); }

    useAt(node: NodeId, context: ContextId): UseKind | null {
        const owner = this.contextFor(node);
        if (owner === null || owner.index() !== context.index()) return null;
        return this.sites.role(node);
    }

    exitOf(scope: ScopeId, context: ContextId): ScopeExits | null {
        return this.context(context).body?.exits(scope) ?? null;
    }
}

export class BodyBuilder {
    readonly substitutions = new Substitutions();
    private entries: Uint32Vector | null;
    private contexts = new List<CheckedContext | null>();
    private declarations: Uint32Vector;
    private sites: Sites;

    constructor(nodes: uint32) {
        this.entries = new Uint32Vector(nodes);
        this.declarations = new Uint32Vector(nodes);
        this.sites = new Sites(nodes);
    }

    outsideDeclarations(this: mut<BodyBuilder>, limit: uint32): void {
        if (this.entries === null) throw new Error("Closed bodies");
        while (this.declarations.count() < limit) {
            this.declarations.append(0);
            this.sites.add(null, null);
        }
    }

    private associate(this: mut<BodyBuilder>, node: NodeId, role: HeaderUse | null, declaration: DeclarationId,
        slot: uint32 | null): void {
        if (node.index() !== this.declarations.count()) throw new Error("Use outside syntax order");
        this.declarations.append(declaration.index() + 1);
        this.sites.add(role, slot);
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
        kind: DeclarationUse): void {
        this.associate(definition, kind, declaration, null);
        const annotation = syntax.decorator(definition);
        if (annotation !== null) {
            this.associate(annotation, "Decorator", declaration, null);
            this.associate(syntax.child(annotation, 0), "DecoratorName", declaration, null);
        } else {
            const count = syntax.namePosition(definition);
            for (let index: uint32 = 0; index < count; index += 1) {
                const modifier = syntax.child(definition, index);
                const form = syntax.kind(modifier);
                if (form !== "Private" && form !== "Public" && form !== "Readonly" && form !== "Static") throw new Error("Unexpected modifier");
                this.associate(modifier, form, declaration, null);
            }
        }
        const key = syntax.operatorKey(definition);
        if (key !== null) {
            this.associate(key, "OperatorKey", declaration, null);
            this.associate(syntax.child(key, 0), "OperatorBase", declaration, null);
        }
        this.associate(syntax.definitionName(definition), "DefiningName", declaration, null);
        const list = syntax.typeParameters(definition);
        if (list !== null) {
            this.associate(list, "TypeParameters", declaration, null);
            for (let position: uint32 = 0; position < syntax.childCount(list); position += 1) {
                const binder = syntax.child(list, position);
                this.associate(binder, "TypeParameter", declaration, null);
                this.associate(syntax.child(binder, 0), "TypeParameterName", declaration, null);
                for (let slot: uint32 = 1; slot < syntax.childCount(binder); slot += 1) {
                    const bound = syntax.child(binder, slot);
                    if (syntax.kind(bound) === "TypeHead") {
                        this.associate(bound, "TypeHead", declaration, null);
                        continue;
                    }
                    const first = syntax.child(bound, 1);
                    const constructor = syntax.kind(first) === "ArityLiteral";
                    this.associate(bound, constructor ? "ConstructorBound" : "ConstraintApplication", declaration, null);
                    this.associate(syntax.child(bound, 0), "TypeHead", declaration, null);
                    if (constructor) this.associate(first, "ArityLiteral", declaration, null);
                    this.annotation(syntax, constructor ? new NodeId(first.index() + 1) : first, syntax.subtreeEnd(bound), declaration, null);
                }
            }
        }
    }

    private signature(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId | null, limit: uint32): void {
        const receiver = syntax.receiver(definition);
        if (receiver !== null) {
            this.associate(receiver, "ReceiverParameter", declaration, null);
            this.associate(syntax.child(receiver, 0), "ReceiverName", declaration, null);
            this.annotation(syntax, syntax.child(receiver, 1), syntax.subtreeEnd(receiver), declaration, null);
        }
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const parameter = syntax.parameter(definition, slot);
            this.associate(parameter, "Parameter", declaration, slot);
            this.associate(syntax.child(parameter, 0), "ParameterName", declaration, slot);
            const end = slot + 1 === syntax.parameterCount(definition) ? annotation?.index() ?? limit : syntax.parameter(definition, slot + 1).index();
            this.annotation(syntax, syntax.child(parameter, 1), end, declaration, slot);
        }
        if (annotation !== null) this.annotation(syntax, annotation, limit, declaration, null);
    }

    typeDeclaration(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32,
        valid: boolean): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Type outside declaration order");
        this.contexts.append(valid ? new CheckedContext(declaration, null, null) : null);
        const kind = syntax.kind(definition);
        if (kind !== "Interface" && kind !== "Requirement" && kind !== "Field" && kind !== "TypeAlias" && kind !== "Class") throw new Error("Expected type declaration");
        this.head(syntax, declaration, definition, kind);
        const implementations = syntax.implementations(definition);
        if (implementations !== null) {
            this.associate(implementations, "Implements", declaration, null);
            for (let index: uint32 = 0; index < syntax.childCount(implementations); index += 1) {
                const claim = syntax.child(implementations, index);
                const head = syntax.constraintHead(claim);
                if (head.index() !== claim.index()) this.associate(claim, "ConstraintApplication", declaration, null);
                this.annotation(syntax, head, syntax.subtreeEnd(claim), declaration, null);
            }
        }
        if (kind === "Requirement") this.signature(syntax, declaration, definition, syntax.result(definition), end);
        if (kind === "Field") this.annotation(syntax, syntax.fieldType(definition), end, declaration, null);
        if (kind === "TypeAlias") this.annotation(syntax, syntax.aliasTarget(definition), end, declaration, null);
    }

    begin(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId | null, block: NodeId, extent: uint32): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Body outside declaration order");
        const template = syntax.isTemplate(declaration.index());
        const form = syntax.kind(definition);
        const kind = form === "Constructor" ? template ? "ConstructorTemplate" : "Constructor"
            : form === "Method" ? template ? "MethodTemplate" : "Method"
            : form === "StaticMethod" ? template ? "StaticMethodTemplate" : "StaticMethod"
            : template ? "FunctionTemplate" : "Function";
        this.head(syntax, declaration, definition, kind);
        this.signature(syntax, declaration, definition, annotation, block.index());
        this.associate(block, "Block", declaration, null);
        let position = block.index() + 1;
        while (position < extent) {
            const node = new NodeId(position);
            const form = syntax.kind(node);
            this.associate(node, form === "Block" || form === "TypeArguments" ? form : null, declaration, null);
            position += 1;
            if (form === "Let" || form === "Const" || form === "UninitializedLet") {
                this.associate(syntax.child(node, 0), null, declaration, null);
                position += 1;
                const annotation = syntax.localType(node);
                if (annotation !== null) {
                    position = syntax.subtreeEnd(annotation);
                    this.annotation(syntax, annotation, position, declaration, null);
                }
            } else if (form === "TypeArguments") {
                position = syntax.subtreeEnd(node);
                this.annotation(syntax, syntax.child(node, 0), position, declaration, null);
            } else if (form === "ConstructorTarget") {
                this.associate(syntax.child(node, 0), null, declaration, null);
                position += 1;
                if (syntax.childCount(node) > 1) {
                    position = syntax.subtreeEnd(node);
                    this.annotation(syntax, syntax.child(node, 1), position, declaration, null);
                }
            }
        }
    }

    decide(this: mut<BodyBuilder>, node: NodeId, action: Action): void {
        if (this.entries === null) throw new Error("Closed bodies");
        this.sites.decide(node, action);
    }

    action(node: NodeId): Action | null { return this.sites.action(node); }

    takePayload(this: mut<BodyBuilder>, argument: NodeId): void {
        if (this.entries === null) throw new Error("Closed bodies");
        this.sites.takePayload(argument);
    }

    complete(this: mut<BodyBuilder>, declaration: DeclarationId, body: CheckedBody | null): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Body outside declaration order");
        if (body === null) {
            this.contexts.append(null);
            return;
        }
        const role = this.sites.role(body.functionNode());
        const template = role === "FunctionTemplate" || role === "ConstructorTemplate"
            || role === "MethodTemplate" || role === "StaticMethodTemplate";
        const entry = template ? null : new EntryId(this.entries.count());
        this.contexts.append(new CheckedContext(declaration, body, entry));
        if (entry !== null) this.entries.append(declaration.index());
    }

    finish(this: mut<BodyBuilder>): Bodies {
        const entries = this.entries;
        if (entries === null) throw new Error("Closed bodies");
        this.entries = null;
        return new Bodies(entries, this.contexts, this.declarations, this.sites);
    }
}
