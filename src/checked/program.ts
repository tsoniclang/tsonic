import type { Bindings } from "../binding/scopes.js";
import type { borrow, owned } from "../platform/core.js";
import { issueCredential } from "../platform/identity.js";
import { ContextId, type DeclarationId, EntryId, type ModuleId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import type { ProgramData } from "./data.js";
import { CheckedCore, CheckedDeclaration, CheckedEntry, CheckedLink, CheckedRoot, CheckedType } from "./observations.js";
import { CheckedUse, useKind } from "./use.js";
import { ExitRange } from "./exits.js";
import { type CoreRef, type ContextRange, type ContextRef, type DeclarationRange, type DeclarationRef, type EntryRange, type EntryRef,
    type ModuleRange, type ModuleRef, type NodeRef, Read, ReferenceRange, validate, type ScopeRef, type TypeRef } from "./references.js";
import { SourceUnit } from "./source.js";

export class CheckedProgram {
    readonly #data: ProgramData;

    constructor(data: owned<ProgramData>) {
        this.#data = data;
    }

    root(): CheckedRoot { return new CheckedRoot(this.#data); }
    modules(): ModuleRange { return new ReferenceRange<ModuleId>(this.#data.refs.module, 0, this.#data.bindings.syntax().fileCount()); }

    source(module: ModuleRef): Read<SourceUnit> {
        const result = validate(this.#data.refs.module, module, this.#data.bindings.syntax().fileCount());
        if (!result.ok()) return Read.failure<SourceUnit>(result.issue());
        return Read.success(new SourceUnit(this.#data, result.value()));
    }

    link(reference: NodeRef): Read<CheckedLink> {
        const position = validate(this.#data.refs.node, reference, this.#data.bindings.syntax().count());
        if (!position.ok()) return Read.failure<CheckedLink>(position.issue());
        const node = new NodeId(position.value());
        const binding = this.#data.bindings.link(node);
        if (binding === null) return Read.crossed<CheckedLink>();
        return Read.success(new CheckedLink(this.#data, binding));
    }

    core(reference: CoreRef): Read<CheckedCore> {
        const catalog = this.#data.bindings.core();
        const position = validate(this.#data.refs.core, reference, catalog.count());
        if (!position.ok()) return Read.failure<CheckedCore>(position.issue());
        return Read.success(new CheckedCore(catalog.at(position.value())));
    }

    declarations(): DeclarationRange {
        return new ReferenceRange<DeclarationId>(this.#data.refs.declaration, 0, this.#data.bindings.count());
    }

    declaration(reference: DeclarationRef): Read<CheckedDeclaration> {
        const result = validate(this.#data.refs.declaration, reference, this.#data.bindings.count());
        if (!result.ok()) return Read.failure<CheckedDeclaration>(result.issue());
        const id = this.#data.bindings.declarationAt(result.value());
        return Read.success(new CheckedDeclaration(this.#data, id));
    }

    implementation(head: NodeRef, requirement: DeclarationRef): Read<DeclarationRef> {
        const site = validate(this.#data.refs.node, head, this.#data.bindings.syntax().count());
        if (!site.ok()) return Read.failure<DeclarationRef>(site.issue());
        const bindings: borrow<Bindings> = this.#data.bindings;
        const member = validate(this.#data.refs.declaration, requirement, bindings.count());
        if (!member.ok()) return Read.failure<DeclarationRef>(member.issue());
        const method = this.#data.headers.implementation(new NodeId(site.value()), bindings.declarationAt(member.value()));
        if (method === null) return Read.crossed<DeclarationRef>();
        return Read.success(issueCredential(this.#data.refs.declaration, method.index()));
    }

    type(reference: TypeRef): Read<CheckedType> {
        const result = validate(this.#data.refs.type, reference, this.#data.headers.types().count());
        if (!result.ok()) return Read.failure<CheckedType>(result.issue());
        return Read.success(new CheckedType(this.#data, new TypeId(result.value())));
    }

    entries(): EntryRange {
        return new ReferenceRange<EntryId>(this.#data.refs.entry, 0, this.#data.bodies.count());
    }

    entry(reference: EntryRef): Read<CheckedEntry> {
        const result = validate(this.#data.refs.entry, reference, this.#data.bodies.count());
        if (!result.ok()) return Read.failure<CheckedEntry>(result.issue());
        return Read.success(new CheckedEntry(this.#data, new EntryId(result.value())));
    }

    contexts(reference: NodeRef): Read<ContextRange> {
        const result = validate(this.#data.refs.node, reference, this.#data.bindings.syntax().count());
        if (!result.ok()) return Read.failure<ContextRange>(result.issue());
        const context = this.#data.bodies.contextFor(new NodeId(result.value()));
        if (context === null) return Read.success(new ReferenceRange<ContextId>(this.#data.refs.context, 0, 0));
        return Read.success(new ReferenceRange<ContextId>(this.#data.refs.context, context.index(), this.#data.bodies.width(context)));
    }

    use(node: NodeRef, context: ContextRef): Read<CheckedUse> {
        const position = validate(this.#data.refs.node, node, this.#data.bindings.syntax().count());
        if (!position.ok()) return Read.failure<CheckedUse>(position.issue());
        const owner = validate(this.#data.refs.context, context, this.#data.bodies.contextCount());
        if (!owner.ok()) return Read.failure<CheckedUse>(owner.issue());
        const site = new NodeId(position.value());
        const key = new ContextId(owner.value());
        const role = useKind(this.#data.bodies, site, key);
        if (role === null) return Read.crossed<CheckedUse>();
        return Read.success(new CheckedUse(this.#data, role, site, key));
    }

    exits(scope: ScopeRef, context: ContextRef): Read<ExitRange> {
        const position = validate(this.#data.refs.scope, scope, this.#data.bindings.scopeCount());
        if (!position.ok()) return Read.failure<ExitRange>(position.issue());
        const owner = validate(this.#data.refs.context, context, this.#data.bodies.contextCount());
        if (!owner.ok()) return Read.failure<ExitRange>(owner.issue());
        const key = new ContextId(owner.value());
        const selected = this.#data.bodies.context(key);
        if (selected.inventory === null) return Read.crossed<ExitRange>();
        const scopeId = new ScopeId(position.value());
        const slot = this.#data.bodies.scopes(selected.inventory).exitPosition(scopeId);
        if (slot === null) return Read.crossed<ExitRange>();
        return Read.success(new ExitRange(this.#data, selected.inventory, slot, scopeId, key, selected.specialization));
    }
}
