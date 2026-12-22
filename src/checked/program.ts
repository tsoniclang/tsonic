import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { Bindings } from "../binding/scopes.js";
import { invalidRange, isUint32, move, type borrow, type origins, type owned, type uint32 } from "../platform/core.js";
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
    private readonly slot: PrivateRecord<ProgramData>;

    constructor(data: owned<ProgramData>) {
        this.slot = storeRecord("CheckedProgram", move(data));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    root(): CheckedRoot { return new CheckedRoot(readRecord(this, this.slot, "CheckedProgram")); }
    modules(): ModuleRange {
        const view = readRecord(this, this.slot, "CheckedProgram");
        return new ReferenceRange<ModuleId>(view.refs.module, 0, view.bindings.syntax().fileCount());
    }

    // Same public positions as modules().at and SourceUnit.nodes().at.
    // The resulting credential depends only on this program.
    nodeAt(modulePosition: owned<uint32>, nodePosition: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const syntax = view.bindings.syntax();
        if (!isUint32(modulePosition) || modulePosition >= syntax.fileCount()) invalidRange("Invalid module position");
        const file = syntax.file(modulePosition);
        if (!isUint32(nodePosition) || nodePosition >= file.parsed.count()) invalidRange("Invalid node position");
        return issueCredential(view.refs.node, file.start + nodePosition);
    }

    source(module: ModuleRef): origins<Read<SourceUnit>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.module, module, view.bindings.syntax().fileCount());
        if (!result.ok()) return Read.failure<SourceUnit>(result.issue());
        return Read.success(new SourceUnit(view, result.value()));
    }

    link(reference: NodeRef): origins<Read<CheckedLink>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const position = validate(view.refs.node, reference, view.bindings.syntax().count());
        if (!position.ok()) return Read.failure<CheckedLink>(position.issue());
        const node = new NodeId(position.value());
        const binding = view.bindings.link(node);
        if (binding === null) return Read.crossed<CheckedLink>();
        return Read.success(new CheckedLink(view, binding));
    }

    core(reference: CoreRef): Read<CheckedCore> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const catalog = view.bindings.core();
        const position = validate(view.refs.core, reference, catalog.count());
        if (!position.ok()) return Read.failure<CheckedCore>(position.issue());
        return Read.success(new CheckedCore(catalog.at(position.value())));
    }

    declarations(): DeclarationRange {
        const view = readRecord(this, this.slot, "CheckedProgram");
        return new ReferenceRange<DeclarationId>(view.refs.declaration, 0, view.bindings.count());
    }

    declaration(reference: DeclarationRef): origins<Read<CheckedDeclaration>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.declaration, reference, view.bindings.count());
        if (!result.ok()) return Read.failure<CheckedDeclaration>(result.issue());
        const id = view.bindings.declarationAt(result.value());
        return Read.success(new CheckedDeclaration(view, id));
    }

    implementation(head: NodeRef, requirement: DeclarationRef): origins<Read<DeclarationRef>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const site = validate(view.refs.node, head, view.bindings.syntax().count());
        if (!site.ok()) return Read.failure<DeclarationRef>(site.issue());
        const bindings: borrow<Bindings> = view.bindings;
        const member = validate(view.refs.declaration, requirement, bindings.count());
        if (!member.ok()) return Read.failure<DeclarationRef>(member.issue());
        const method = view.headers.implementation(new NodeId(site.value()), bindings.declarationAt(member.value()));
        if (method === null) return Read.crossed<DeclarationRef>();
        return Read.success(issueCredential(view.refs.declaration, method.index()));
    }

    type(reference: TypeRef): origins<Read<CheckedType>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.type, reference, view.headers.types().count());
        if (!result.ok()) return Read.failure<CheckedType>(result.issue());
        return Read.success(new CheckedType(view, new TypeId(result.value())));
    }

    entries(): EntryRange {
        const view = readRecord(this, this.slot, "CheckedProgram");
        return new ReferenceRange<EntryId>(view.refs.entry, 0, view.bodies.count());
    }

    entry(reference: EntryRef): origins<Read<CheckedEntry>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.entry, reference, view.bodies.count());
        if (!result.ok()) return Read.failure<CheckedEntry>(result.issue());
        return Read.success(new CheckedEntry(view, new EntryId(result.value())));
    }

    contexts(reference: NodeRef): origins<Read<ContextRange>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.node, reference, view.bindings.syntax().count());
        if (!result.ok()) return Read.failure<ContextRange>(result.issue());
        const context = view.bodies.contextFor(new NodeId(result.value()));
        if (context === null) return Read.success(new ReferenceRange<ContextId>(view.refs.context, 0, 0));
        return Read.success(new ReferenceRange<ContextId>(view.refs.context, context.index(), view.bodies.width(context)));
    }

    use(node: NodeRef, context: ContextRef): origins<Read<CheckedUse>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const position = validate(view.refs.node, node, view.bindings.syntax().count());
        if (!position.ok()) return Read.failure<CheckedUse>(position.issue());
        const owner = validate(view.refs.context, context, view.bodies.contextCount());
        if (!owner.ok()) return Read.failure<CheckedUse>(owner.issue());
        const site = new NodeId(position.value());
        const key = new ContextId(owner.value());
        const role = useKind(view.bodies, site, key);
        if (role === null) return Read.crossed<CheckedUse>();
        return Read.success(new CheckedUse(view, role, site, key));
    }

    exits(scope: ScopeRef, context: ContextRef): origins<Read<ExitRange>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const position = validate(view.refs.scope, scope, view.bindings.scopeCount());
        if (!position.ok()) return Read.failure<ExitRange>(position.issue());
        const owner = validate(view.refs.context, context, view.bodies.contextCount());
        if (!owner.ok()) return Read.failure<ExitRange>(owner.issue());
        const key = new ContextId(owner.value());
        const selected = view.bodies.context(key);
        if (selected.inventory === null) return Read.crossed<ExitRange>();
        const scopeId = new ScopeId(position.value());
        const slot = view.bodies.scopes(selected.inventory).exitPosition(scopeId);
        if (slot === null) return Read.crossed<ExitRange>();
        return Read.success(new ExitRange(view, selected.inventory, slot, scopeId, key, selected.specialization));
    }
}
