import { legacyIsTemplate } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import type { HeaderUse } from "./header-uses.js";
import { type NodeList } from "../syntax/node.js";
import type { Types } from "../types/formation.js";
import type { Interfaces } from "./interfaces.js";
import type { ReleaseSlot } from "./release-profile.js";
import type { Reports } from "../diagnostics/reports.js";
import { AggregateTable } from "../types/value.js";
import { Instances, type Instance, type Destination } from "./instances.js";
import { type ContextId, type EntryId, type InstanceId, type ContextDomain, type EntryDomain } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { Error, invalidRange, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { PairIndex } from "../base/pair-index.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Action } from "./action-columns.js";
import { Actions } from "./operations.js";
import { Sites } from "./sites.js";
import { type CheckedScopes, ScopeTableId } from "./scope-exits.js";

export class CheckedBody implements ImplicitlyCopyable {
    private readonly owner: DeclarationId;
    private readonly site: NodeId;
    private readonly block: NodeId;
    private readonly signature: TypeId;
    private readonly result: TypeId;

    constructor(owner: DeclarationId, site: NodeId, block: NodeId, callable: TypeId, result: TypeId) {
        this.owner = owner;
        this.site = site;
        this.block = block;
        this.signature = callable;
        this.result = result;
    }

    declaration(): DeclarationId { return this.owner; }
    functionNode(): NodeId { return this.site; }
    body(): NodeId { return this.block; }
    callableType(): TypeId { return this.signature; }
    resultType(): TypeId { return this.result; }

    specialize(instance: Instance): CheckedBody {
        return new CheckedBody(this.owner, this.site, this.block, instance.signature, instance.bodyResult);
    }
}

export const currentInventory = new ScopeTableId(null);

export class Definition implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly body: CheckedBody | null;
    readonly executable: boolean;
    readonly inventory: ScopeTableId | null;

    constructor(syntax: Syntax, declaration: DeclarationId, body: CheckedBody | null, inventory: ScopeTableId | null) {
        this.declaration = declaration;
        this.body = body;
        this.inventory = inventory;
        this.executable = body !== null && !legacyIsTemplate(syntax, declaration.position);
    }
}

export class CheckedContext implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly entry: EntryId | null;
    readonly specialization: InstanceId | null;
    readonly body: CheckedBody | null;
    readonly inventory: ScopeTableId | null;

    constructor(definition: Definition, body: CheckedBody | null, entry: EntryId | null, specialization: InstanceId | null) {
        this.inventory = definition.inventory;
        this.specialization = specialization;
        this.declaration = definition.declaration;
        this.body = body;
        this.entry = entry;
    }
}

export class Bodies {
    ops: Actions;
    constants: AggregateTable;
    inventories: List<CheckedScopes>;
    declarations: Uint32Vector;
    sites: Sites;
    instances: Instances;
    independent: PairIndex;
    private entries: Uint32Vector;
    private contexts: List<CheckedContext | null>;
    private offsets: Uint32Vector;

    constructor(nodes: uint32, count: uint32) {
        this.ops = new Actions();
        this.constants = AggregateTable.constants();
        this.inventories = createList<CheckedScopes>();
        this.declarations = new Uint32Vector(nodes);
        this.sites = new Sites(nodes);
        this.instances = new Instances();
        this.independent = new PairIndex();
        this.entries = new Uint32Vector(0xffff_ffff);
        this.contexts = createList<CheckedContext | null>();
        this.offsets = new Uint32Vector(count);
    }

    publish(this: mut<Bodies>, definitions: List<Definition | null>, payloads: NodeList,
        types: mut<Types>, reports: mut<Reports>): boolean {
        if (reports.hasErrors()) this.instances = new Instances();
        types.closeEnvironments();
        if (!this.instances.seal(types, reports)) return false;
        for (let index: uint32 = 0; index < payloads.count(); index += 1) {
            this.sites.takePayload(payloads.at(index));
        }
        let next: uint32 = 0;
        for (let position: uint32 = 0; position < rowCount(definitions); position += 1) {
            const row = rowAt(definitions, position);
            this.offsets.append(rowCount(this.contexts));
            if (row === null) {
                appendRow<CheckedContext | null>(this.contexts, null);
                continue;
            }
            const id = row.executable ? new Id<EntryDomain>(this.entries.count()) : null;
            if (id !== null) this.entries.append(rowCount(this.contexts));
            appendRow<CheckedContext | null>(this.contexts, new CheckedContext(row, row.body, id, null));
            while (next < this.instances.count()) {
                let instance = this.instances.ordered(next);
                if (instance.declaration.position !== position) break;
                if (row.body === null || row.executable) throw new Error("Expected body template");
                const entry = new Id<EntryDomain>(this.entries.count());
                instance.publish(entry);
                this.entries.append(rowCount(this.contexts));
                const body = row.body.specialize(instance);
                appendRow<CheckedContext | null>(this.contexts, new CheckedContext(row, body, entry, instance.id));
                next += 1;
            }
        }
        if (next !== this.instances.count()) throw new Error("Unpublished instances");
        this.ops.commit();
        return true;
    }

    count(): uint32 { return this.entries.count(); }
    entry(id: EntryId): CheckedBody {
        const body = this.context(this.contextOf(id)).body;
        if (body === null) throw new Error("Missing executable body");
        return body;
    }

    cleanupCount(id: ScopeTableId, slot: uint32, instance: InstanceId | null): uint32 {
        return this.scopes(id).rangeAt(slot).cleanupCount(this.instances, instance);
    }

    cleanupSource(id: ScopeTableId, slot: uint32, instance: InstanceId | null, index: uint32): NodeId {
        const source = this.scopes(id).rangeAt(slot).cleanupSource(this.instances, instance, index);
        if (source === null) invalidRange("Invalid cleanup");
        return source;
    }

    contextRelease(context: CheckedContext, site: NodeId): ReleaseSlot | null {
        const inventory = context.inventory;
        return inventory === null ? null : this.releaseAt(inventory, site, context.specialization);
    }

    releaseAt(id: ScopeTableId, site: NodeId, instance: InstanceId | null): ReleaseSlot | null {
        return this.instances.release(instance, this.scopes(id).releaseAtSource(site));
    }

    instanceCount(): uint32 { return this.instances.count(); }

    instance(id: owned<InstanceId>): borrow<Instance> { return this.instances.request(id); }

    projectType(types: Types, id: InstanceId | null, template: TypeId): TypeId {
        return id === null ? template : this.instance(id).type(types, template);
    }

    contextCount(): uint32 { return rowCount(this.contexts); }

    context(id: ContextId): CheckedContext {
        const row = rowAt(this.contexts, id.position);
        if (row === null) throw new Error("Unresolved context");
        return row;
    }

    scopes(id: owned<ScopeTableId>): borrow<CheckedScopes> {
        return rowAt(this.inventories, id.index());
    }

    contextOf(entry: EntryId): ContextId {
        return new Id<ContextDomain>(this.entries.at(entry.position));
    }

    requiresIndependent(node: NodeId): boolean { return this.independent.lookup(node.position, 0) !== null; }

    entryFor(declaration: DeclarationId): EntryId | null {
        const context = rowAt(this.contexts, this.offsets.at(declaration.position));
        return context === null ? null : context.entry;
    }

    instanceEntry(declaration: DeclarationId, key: uint32): EntryId | null {
        const instance = this.instances.find(declaration, key);
        return instance === null ? null : this.instances.request(instance).entry();
    }

    interfaces(): borrow<Interfaces> { return this.instances.interfaces; }

    targetEntry(target: Destination): EntryId {
        if (target.specialization !== null) {
            const instance = this.instance(target.specialization);
            if (instance.declaration.position !== target.declaration.position) throw new Error("Crossed destination");
            return instance.entry();
        }
        const entry = this.entryFor(target.declaration);
        if (entry === null) throw new Error("Unpublished destination");
        return entry;
    }

    selectedEntry(node: NodeId, owner: CheckedContext, declaration: DeclarationId): EntryId | null {
        const selected = this.instances.target(owner.specialization, node);
        if (selected === null) return this.entryFor(declaration);
        return this.targetEntry(selected);
    }

    contextFor(node: NodeId): ContextId | null {
        const occurrence = this.declarations.at(node.position);
        if (occurrence === 0) return null;
        const offset = this.offsets.at(occurrence - 1);
        return rowAt(this.contexts, offset) === null ? null : new Id<ContextDomain>(offset);
    }

    width(first: ContextId): uint32 {
        const next = this.context(first).declaration.position + 1;
        const end = next === this.offsets.count() ? rowCount(this.contexts) : this.offsets.at(next);
        return end - first.position;
    }

    parameterAt(node: NodeId): uint32 | null { return this.sites.parameterAt(this.ops, node); }
    takesPayload(argument: NodeId): boolean { return this.sites.takesPayload(argument); }
    actionAt(node: owned<NodeId>): Action | null { return this.sites.action(node); }
    actionTypeAt(node: NodeId): TypeId | null { return this.sites.actionType(node); }

    private owns(node: NodeId, owner: CheckedContext): boolean {
        return this.declarations.at(node.position) === owner.declaration.position + 1;
    }

    actionIn(node: owned<NodeId>, context: owned<ContextId>): Action | null {
        if (!this.owns(node, this.context(context))) return null;
        return this.sites.action(node);
    }

    headerAt(node: NodeId, context: ContextId): HeaderUse | null {
        const owner = this.context(context);
        if (!this.owns(node, owner)) return null;
        const role = this.sites.header(node);
        return role === null || owner.specialization === null ? role : role.specialized();
    }

    hasHeader(node: NodeId, context: ContextId, expected: HeaderUse): boolean {
        const role = this.headerAt(node, context);
        return role !== null && role.same(expected);
    }
}
