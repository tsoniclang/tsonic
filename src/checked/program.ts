import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { Bindings } from "../binding/scopes.js";
import { move, type borrow, type origins, type owned } from "../platform/core.js";
import { issueCredential } from "../platform/identity.js";
import { ContextId, type DeclarationId, EntryId, type ModuleId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import type { ProgramData } from "./data.js";
import { CheckedCore, CheckedDeclaration, CheckedEntry, CheckedLink, CheckedRoot } from "./observations.js";
import { CheckedType } from "./type-observations.js";
import { CheckedUse } from "./use.js";
import { useKind } from "./use-kinds.js";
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

    source(module: ModuleRef): origins<Read<SourceUnit>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.module, module, view.bindings.syntax().fileCount());
        if (!isLeft(result)) return Read.failure<SourceUnit>(rightValue(result));
        return Read.success(new SourceUnit(view, leftValue(result)));
    }

    link(reference: NodeRef): origins<Read<CheckedLink>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const position = validate(view.refs.node, reference, view.bindings.syntax().count());
        if (!isLeft(position)) return Read.failure<CheckedLink>(rightValue(position));
        const node = new NodeId(leftValue(position));
        const binding = view.bindings.link(node);
        if (binding === null) return Read.crossed<CheckedLink>();
        return Read.success(new CheckedLink(view, binding));
    }

    core(reference: CoreRef): Read<CheckedCore> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const catalog = view.bindings.core();
        const position = validate(view.refs.core, reference, catalog.count());
        if (!isLeft(position)) return Read.failure<CheckedCore>(rightValue(position));
        return Read.success(new CheckedCore(catalog.at(leftValue(position))));
    }

    declarations(): DeclarationRange {
        const view = readRecord(this, this.slot, "CheckedProgram");
        return new ReferenceRange<DeclarationId>(view.refs.declaration, 0, view.bindings.count());
    }

    declaration(reference: DeclarationRef): origins<Read<CheckedDeclaration>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.declaration, reference, view.bindings.count());
        if (!isLeft(result)) return Read.failure<CheckedDeclaration>(rightValue(result));
        const id = view.bindings.declarationAt(leftValue(result));
        return Read.success(new CheckedDeclaration(view, id));
    }

    implementation(head: NodeRef, requirement: DeclarationRef): Read<DeclarationRef> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const site = validate(view.refs.node, head, view.bindings.syntax().count());
        if (!isLeft(site)) return Read.failure<DeclarationRef>(rightValue(site));
        const bindings: borrow<Bindings> = view.bindings;
        const member = validate(view.refs.declaration, requirement, bindings.count());
        if (!isLeft(member)) return Read.failure<DeclarationRef>(rightValue(member));
        const method = view.headers.implementation(new NodeId(leftValue(site)), bindings.declarationAt(leftValue(member)));
        if (method === null) return Read.crossed<DeclarationRef>();
        return Read.success(issueCredential(view.refs.declaration, method.index()));
    }

    type(reference: TypeRef): origins<Read<CheckedType>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.type, reference, view.headers.types().count());
        if (!isLeft(result)) return Read.failure<CheckedType>(rightValue(result));
        return Read.success(new CheckedType(view, new TypeId(leftValue(result))));
    }

    entries(): EntryRange {
        const view = readRecord(this, this.slot, "CheckedProgram");
        return new ReferenceRange<EntryId>(view.refs.entry, 0, view.bodies.count());
    }

    entry(reference: EntryRef): origins<Read<CheckedEntry>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.entry, reference, view.bodies.count());
        if (!isLeft(result)) return Read.failure<CheckedEntry>(rightValue(result));
        return Read.success(new CheckedEntry(view, new EntryId(leftValue(result))));
    }

    contexts(reference: NodeRef): origins<Read<ContextRange>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const result = validate(view.refs.node, reference, view.bindings.syntax().count());
        if (!isLeft(result)) return Read.failure<ContextRange>(rightValue(result));
        const context = view.bodies.contextFor(new NodeId(leftValue(result)));
        if (context === null) return Read.success(new ReferenceRange<ContextId>(view.refs.context, 0, 0));
        return Read.success(new ReferenceRange<ContextId>(view.refs.context, context.index(), view.bodies.width(context)));
    }

    use(node: NodeRef, context: ContextRef): origins<Read<CheckedUse>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const position = validate(view.refs.node, node, view.bindings.syntax().count());
        if (!isLeft(position)) return Read.failure<CheckedUse>(rightValue(position));
        const owner = validate(view.refs.context, context, view.bodies.contextCount());
        if (!isLeft(owner)) return Read.failure<CheckedUse>(rightValue(owner));
        const site = new NodeId(leftValue(position));
        const key = new ContextId(leftValue(owner));
        const role = useKind(view.bodies, site, key);
        if (role === null) return Read.crossed<CheckedUse>();
        return Read.success(new CheckedUse(view, role, site, key));
    }

    exits(scope: ScopeRef, context: ContextRef): origins<Read<ExitRange>, this> {
        const view = readRecord(this, this.slot, "CheckedProgram");
        const position = validate(view.refs.scope, scope, view.bindings.scopeCount());
        if (!isLeft(position)) return Read.failure<ExitRange>(rightValue(position));
        const owner = validate(view.refs.context, context, view.bodies.contextCount());
        if (!isLeft(owner)) return Read.failure<ExitRange>(rightValue(owner));
        const key = new ContextId(leftValue(owner));
        const selected = view.bodies.context(key);
        if (selected.inventory === null) return Read.crossed<ExitRange>();
        const scopeId = new ScopeId(leftValue(position));
        const slot = view.bodies.scopes(selected.inventory).exitPosition(scopeId);
        if (slot === null) return Read.crossed<ExitRange>();
        return Read.success(new ExitRange(view, selected.inventory, slot, scopeId, key, selected.specialization));
    }
}
