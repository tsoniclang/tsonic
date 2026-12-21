import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { ThreadUse } from "../signatures/threads.js";
import { callableSource, invokedDefinition } from "./failures.js";
import type { Instance } from "./instances.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { Action } from "./operations.js";

function independentClosure(syntax: Syntax, headers: Headers, builder: BodyBuilder,
    source: NodeId, reports: mut<Reports>): boolean {
    const value = syntax.kind(source) === "Const" ? syntax.child(source, syntax.childCount(source) - 1) : source;
    const initializer = callableSource(syntax, builder, value, reports);
    if (initializer === null || initializer === "Dynamic") return false;
    const site = syntax.span(source);
    if (syntax.kind(initializer) === "ExternalFunction") return headers.external.at(syntax, initializer)?.affinity() === "Independent";
    headers.threadUses.append(new ThreadUse(site, initializer));
    if (syntax.kind(initializer) !== "Arrow") return true;
    const action = builder.action(initializer);
    if (action?.kind !== "Closure") throw new Error("Missing closure action");
    const captures = action.captures;
    if (captures === null) return true;
    if (!reports.admitWork("access", captures.count(), site)) return false;
    for (let slot: uint32 = 0; slot < captures.count(); slot += 1) {
        const entry = captures.at(slot);
        const projected = builder.action(entry.site);
        if (entry.grant !== "Owned" || projected === null || !headers.permitsThread(projected.type, "Sendable", reports, site)) return false;
    }
    return true;
}

export function checkTransfer(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: Initialization, site: NodeId, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    const at = syntax.span(site);
    const origin = syntax.span(source);
    const retained = writes.loans?.carried(writes, source, at, reports) ?? null;
    if (reports.stopped()) return false;
    if (retained !== null && retained.count() !== 0) {
        reports.report(Finding.suspension("SUSPEND03", at, origin));
        return false;
    }
    if (syntax.kind(source) === "Parameter" && syntax.functionKind(bindings.definition(owner)) === "Async"
        && headers.parameterAccess(source) !== "OwnedArgument") {
        reports.report(Finding.suspension("SUSPEND03", at, origin));
        return false;
    }
    if (headers.types().kind(storage) === "Callable" ? independentClosure(syntax, headers, builder, source, reports)
        : headers.permitsThread(storage, "Sendable", reports, at)) return true;
    if (!reports.stopped()) reports.report(Finding.suspension("SEND01", at, origin));
    return false;
}

function carried(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, owner: DeclarationId,
    writes: mut<Initialization>, node: NodeId, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    let crossed = writes.crossings(source);
    if (crossed === null) return true;
    if (!checkTransfer(syntax, bindings, headers, builder, owner, writes, node, source, storage, reports)) return false;
    while (crossed !== null) {
        if (!reports.admitWork("flow", 1, syntax.span(node))) return false;
        builder.continuations.retain(crossed.cut, source, "Binding");
        crossed = crossed.previous;
    }
    return true;
}

export function continuation(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, action: Action, reports: mut<Reports>): boolean {
    switch (action.kind) {
        case "Await":
        case "Yield": {
            const guard = writes.lastGuard();
            if (guard !== null) {
                reports.report(Finding.suspension("SUSPEND03", syntax.span(node), syntax.span(guard)));
                return false;
            }
            return writes.suspend(node, syntax.span(node), reports);
        }
        case "BindLocal":
        case "ReplaceLocal": case "InitializeLocal": case "ConditionalLocalWrite":
            if (action.access === "Value" || action.kind === "BindLocal") writes.establish(action.local);
            return true;
        case "ReplaceParameter": case "InitializeParameter": case "ConditionalParameterWrite": {
            const source = syntax.parameter(bindings.definition(owner), action.parameter);
            if (headers.parameterAccess(source) === "OwnedArgument") writes.establish(source);
            return true;
        }
        case "ParameterRead": case "ParameterCopy": case "ParameterPlace": {
            const source = syntax.parameter(bindings.definition(owner), action.parameter);
            if (action.kind === "ParameterPlace" && headers.parameterAccess(source) === "OwnedArgument") return true;
            return carried(syntax, bindings, headers, builder, owner, writes, node, source, action.storage, reports);
        }
        case "LocalPlace":
            if (action.access === "Value") return true;
            return carried(syntax, bindings, headers, builder, owner, writes, node, action.local, action.storage, reports);
        case "LocalRead": case "LocalCopy":
            return carried(syntax, bindings, headers, builder, owner, writes, node, action.local, action.storage, reports);
        case "Closure": {
            const captures = action.captures;
            if (captures === null) return true;
            if (!reports.admitWork("access", captures.count(), syntax.span(node))) return false;
            for (let slot: uint32 = 0; slot < captures.count(); slot += 1) {
                const root = captures.at(slot).root;
                if (writes.crossings(root) === null) continue;
                const binding = builder.action(root);
                const storage = binding?.kind === "BindLocal" || binding?.kind === "DeclareLocal"
                    ? binding.storage : headers.typeAt(root);
                if (storage === null) throw new Error("Missing captured root type");
                if (!carried(syntax, bindings, headers, builder, owner, writes, node, root, storage, reports)) return false;
            }
            return true;
        }
        default: return true;
    }
}

class Invocation {
    readonly definition: NodeId;
    readonly instance: Instance | null;

    constructor(definition: NodeId, instance: Instance | null) {
        this.definition = definition;
        this.instance = instance;
    }
}

class Affinity {
    readonly pending = new List<Invocation>();
    private readonly visited = new PairIndex();
    private readonly released = new PairIndex();
    unproven: NodeId | null = null;

    call(this: mut<Affinity>, definition: NodeId, instance: Instance | null): void {
        if (this.visited.insert(definition.index(), instance?.ordinal ?? 0, 0) === null) {
            this.pending.append(new Invocation(definition, instance));
        }
    }

    cleanup(this: mut<Affinity>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        source: NodeId, instance: Instance | null, reports: mut<Reports>): boolean {
        const slot = builder.releaseAt(source, instance);
        if (slot === null || slot.kind === "GuardRelease") return true;
        const types = headers.types();
        let actual = slot.storage;
        if (syntax.kind(source) === "Const" && types.kind(actual) === "Interface") {
            const value = syntax.child(source, syntax.childCount(source) - 1);
            const witness = builder.instances.interfaces.witness(instance, value);
            if (witness !== null) actual = witness.source;
        }
        if (this.released.insert(actual.index(), 0, 0) !== null) return true;
        const effects = builder.releases.effects(syntax, bindings, headers, builder, actual, source, reports);
        if (effects === null || !reports.admitWork("flow", effects.hooks.count(), syntax.span(source))) return false;
        if (effects.interfacePayload) this.unproven ??= source;
        for (let index: uint32 = 0; index < effects.hooks.count(); index += 1) {
            const hook = effects.hooks.at(index);
            const key = types.sequence(null, hook.receiver);
            this.call(bindings.definition(hook.hook), key === null ? null : builder.instances.find(hook.hook, key));
        }
        return true;
    }
}

export function checkAffinity(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    reports: mut<Reports>): boolean {
    const roots = headers.threadUses;
    if (roots.count() === 0 || reports.hasErrors()) return true;
    const skipped = builder.failures.inactive(roots.at(0).site, reports);
    if (skipped === null) return false;
    const graph = new Affinity();
    for (let index: uint32 = 0; index < roots.count(); index += 1) {
        const root = roots.at(index);
        graph.call(root.definition, null);
        while (graph.pending.count() !== 0) {
            const invocation = graph.pending.pop();
            const source = invocation.definition;
            const instance = invocation.instance;
            const body = syntax.kind(source) === "Arrow" ? syntax.arrowBody(source) : syntax.body(source);
            const cleanup = builder.hasReleases(body, instance);
            if (cleanup) {
                const count = syntax.parameterCount(source);
                if (!reports.admitWork("flow", count, root.site)
                    || !graph.cleanup(syntax, bindings, headers, builder, source, instance, reports)) return false;
                for (let slot: uint32 = 0; slot < count; slot += 1) {
                    if (!graph.cleanup(syntax, bindings, headers, builder, syntax.parameter(source, slot), instance, reports)) return false;
                }
            }
            const end = syntax.subtreeEnd(body);
            if (!reports.admitWork("flow", end - body.index(), root.site)) return false;
            for (let position = body.index(); position < end; position += 1) {
                const node = new NodeId(position);
                const action = builder.action(node);
                if (action === null) continue;
                if (action.kind === "Closure") {
                    position = syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (skipped.lookup(position, 0) !== null) continue;
                if (cleanup && !graph.cleanup(syntax, bindings, headers, builder, node, instance, reports)) return false;
                if (action.kind === "SourceCall" || action.kind === "Construct" || action.kind === "MethodCall"
                    || action.kind === "OperatorCall" || action.kind === "OperatorUpdate") {
                    const linked = builder.instances.target(instance, node);
                    if (linked !== null) {
                        graph.call(bindings.definition(linked.declaration), linked.instance);
                        continue;
                    }
                }
                const target = invokedDefinition(syntax, builder, node, action, reports);
                if (reports.stopped()) return false;
                if (target === null) continue;
                if (target !== "Dynamic" && syntax.kind(target) !== "ExternalFunction") {
                    graph.call(target, syntax.kind(target) === "Arrow" ? instance : null);
                    continue;
                }
                if (target !== "Dynamic" && headers.external.at(syntax, target)?.affinity() === "Independent") continue;
                return reports.report(Finding.suspension("SEND01", root.site, syntax.span(node)));
            }
            if (graph.unproven !== null) return reports.report(Finding.suspension("SEND01", root.site, syntax.span(graph.unproven)));
        }
    }
    while (roots.count() > 0) roots.pop();
    return true;
}
