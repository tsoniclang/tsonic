import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import { invokedDefinition } from "./failures.js";
import type { Initialization } from "./initialization.js";
import type { Instance } from "./instances.js";
import { canCarry, carriedOrigins } from "./loans.js";
import type { Action } from "./operations.js";

class Edge {
    readonly formal: NodeId | null;
    readonly source: NodeId;
    readonly argument: NodeId;

    constructor(formal: NodeId | null, source: NodeId, argument: NodeId) {
        this.formal = formal;
        this.source = source;
        this.argument = argument;
    }
}

export class Retention {
    private readonly edges = new List<Edge>();
    readonly required = new PairIndex();

    mark(): uint32 { return this.edges.count(); }

    rewind(this: mut<Retention>, mark: uint32): void {
        while (this.edges.count() > mark) this.edges.pop();
    }

    connect(this: mut<Retention>, formal: NodeId | null, sources: List<NodeId>, argument: NodeId,
        syntax: Syntax, reports: mut<Reports>): boolean {
        const count = sources.count();
        if (count === 0) return true;
        if (!reports.admitWork("access", count, syntax.span(argument))) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            this.edges.append(new Edge(formal, sources.at(index), argument));
        }
        return true;
    }

    close(this: mut<Retention>, syntax: Syntax, reports: mut<Reports>): boolean {
        if (this.edges.count() === 0 || reports.hasErrors()) return true;
        const pending = new List<Edge>();
        const positions = new PairIndex();
        const actuals = new List<List<Edge>>();
        for (let index: uint32 = 0; index < this.edges.count(); index += 1) {
            const edge = this.edges.at(index);
            if (edge.formal === null) {
                pending.append(edge);
                continue;
            }
            const slot = actuals.count();
            const prior = positions.insert(edge.formal.index(), 0, slot);
            if (prior === null) actuals.append(new List<Edge>());
            actuals.at(prior ?? slot).append(edge);
        }
        for (let index: uint32 = 0; index < pending.count(); index += 1) {
            const edge = pending.at(index);
            const source = edge.source;
            const kind = syntax.kind(source);
            if (kind !== "Parameter" && kind !== "ArrowParameter" && kind !== "Method") {
                reports.report(Finding.access("ORIGIN02", syntax.span(edge.argument), syntax.span(source)));
                return false;
            }
            if (this.required.insert(source.index(), 0, 0) !== null) continue;
            const slot = positions.lookup(source.index(), 0);
            if (slot === null) continue;
            const callers = actuals.at(slot);
            if (!reports.admitWork("access", callers.count(), syntax.span(source))) return false;
            for (let next: uint32 = 0; next < callers.count(); next += 1) pending.append(callers.at(next));
        }
        this.rewind(0);
        return true;
    }
}

function destination(syntax: Syntax, builder: BodyBuilder, node: NodeId, action: Action,
    reports: mut<Reports>): NodeId | "Dynamic" | null {
    if (action.kind === "ResourceBuild") return action.resource.name === "Shared" || action.resource.name === "Mutex" ? "Dynamic" : null;
    return invokedDefinition(syntax, builder, node, action, reports);
}

function detached(syntax: Syntax, headers: Headers, target: NodeId | "Dynamic", slot: uint32): boolean {
    if (target === "Dynamic") return true;
    if (syntax.kind(target) === "ExternalFunction") {
        const contract = headers.external.at(syntax, target);
        if (contract === null) throw new Error("Missing external retention contract");
        return contract.parameter(slot).retained();
    }
    return syntax.functionKind(target) === "Generator";
}

function store(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, argument: NodeId, formal: NodeId | null,
    type: TypeId, reports: mut<Reports>): boolean {
    if (!canCarry(syntax, bindings, headers, builder, type, argument, reports)) return !reports.stopped();
    const sources = carriedOrigins(syntax, bindings, owner, headers, builder, writes, argument, reports);
    return sources !== null && builder.retention.connect(formal, sources, argument, syntax, reports);
}

export function recordHandoff(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, action: Action, signature: TypeId,
    reports: mut<Reports>): boolean {
    const target = destination(syntax, builder, node, action, reports);
    if (target === null) return !reports.stopped();
    const types = headers.types();
    if (action.kind === "MethodCall" && action.target.access === "Owned") {
        const base = action.target.base;
        const receiver = builder.action(builder.delivered(syntax, base));
        if (receiver === null || !store(syntax, bindings, headers, builder, owner, writes, base,
            target === "Dynamic" ? null : target, receiver.type, reports)) return false;
    }
    for (let slot: uint32 = 0; slot < types.parameterCount(signature); slot += 1) {
        if (types.parameterAccess(signature, slot) !== "OwnedArgument") continue;
        const escape = detached(syntax, headers, target, slot);
        if (!escape && target !== "Dynamic" && syntax.kind(target) === "ExternalFunction") continue;
        const formal = target === "Dynamic" || escape ? null : syntax.parameter(target, slot);
        if (!store(syntax, bindings, headers, builder, owner, writes, syntax.argument(node, slot), formal,
            types.parameterType(signature, slot), reports)) return false;
    }
    return true;
}

function persistentStorage(syntax: Syntax, bindings: Bindings, builder: BodyBuilder, node: NodeId,
    action: Action, reports: mut<Reports>): TypeId | null {
    if (action.kind !== "ReplaceField" && action.kind !== "InitializeField" && action.kind !== "ConditionalFieldWrite"
        && action.kind !== "ReplaceIndex" && action.kind !== "ReplacePayload") return null;
    let site = syntax.ungroup(syntax.child(node, 0));
    const target = builder.action(site);
    if (target?.kind !== "FieldPlace" && target?.kind !== "IndexPlace" && target?.kind !== "PayloadPlace") {
        throw new Error("Missing storage projection");
    }
    while (true) {
        const current = builder.action(site);
        if (current === null) throw new Error("Missing storage owner");
        if (current.kind === "PayloadPlace" || current.kind === "PayloadRead") return target.storage;
        const field = current.kind === "FieldPlace" || current.kind === "FieldRead";
        if (!field && current.kind !== "IndexPlace" && current.kind !== "IndexRead") return null;
        if (current !== target && !reports.admitWork("access", 1, syntax.span(site))) return null;
        if (field) {
            const parent = bindings.parent(current.field);
            if (parent !== null && bindings.decorator(parent)?.kind === "ReferenceDecorator") return target.storage;
        }
        site = syntax.ungroup(syntax.child(site, 0));
    }
}

export function recordWrite(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, action: Action, reports: mut<Reports>): boolean {
    const storage = persistentStorage(syntax, bindings, builder, node, action, reports);
    return storage === null ? !reports.stopped()
        : store(syntax, bindings, headers, builder, owner, writes, syntax.child(node, 1), null, storage, reports);
}

function closedStorage(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, source: NodeId,
    storage: TypeId, instance: Instance, reports: mut<Reports>): boolean {
    if (!canCarry(syntax, bindings, headers, builder, storage, source, reports, "BorrowedStorage")) return !reports.stopped();
    if (!reports.stopped()) reports.report(Finding.access("ORIGIN02", syntax.span(source), instance.site));
    return false;
}

export function checkDetachedStorage(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    instance: mut<Instance>, node: NodeId, action: Action, signature: TypeId | null, reports: mut<Reports>): boolean {
    const types = headers.types();
    if (signature === null) {
        const storage = persistentStorage(syntax, bindings, builder, node, action, reports);
        if (storage === null || !types.open(storage)) return !reports.stopped();
        if (!instance.prepare(types, builder.substitutions, storage, reports, syntax.span(node))) return false;
        return closedStorage(syntax, bindings, headers, builder, syntax.child(node, 1), instance.type(types, storage), instance, reports);
    }
    if (!types.open(signature) || !types.hasNonReadInput(signature)) return true;
    const target = destination(syntax, builder, node, action, reports);
    if (target === null) return !reports.stopped();
    const closed = instance.type(types, signature);
    for (let slot: uint32 = 0; slot < types.parameterCount(closed); slot += 1) {
        if (types.parameterAccess(closed, slot) !== "OwnedArgument"
            || !types.open(types.parameterType(signature, slot)) || !detached(syntax, headers, target, slot)) continue;
        if (!closedStorage(syntax, bindings, headers, builder, syntax.argument(node, slot),
            types.parameterType(closed, slot), instance, reports)) return false;
    }
    return true;
}
