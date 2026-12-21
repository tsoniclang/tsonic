import { NodeList } from "../model/id-lists.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, type InstanceId, NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { ThreadUse } from "../signatures/threads.js";
import { captureStorage } from "./captures.js";
import type { Support } from "./loans.js";
import type { Capture } from "./environment.js";
import { callableSource, type InvocationTarget, invokedDefinition } from "./failures.js";
import type { Handlers } from "./handlers.js";
import type { Instance } from "./instances.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { Action } from "./operations.js";

function provider(syntax: Syntax, builder: BodyBuilder, source: NodeId, reports: mut<Reports>): InvocationTarget | null {
    const value = syntax.kind(source) === "Const" ? syntax.child(source, syntax.childCount(source) - 1) : source;
    return callableSource(syntax, builder, value, reports);
}

function captureSource(capture: Capture): NodeId {
    return capture.depth === 0 ? capture.root : capture.site;
}

function independentClosure(syntax: Syntax, headers: Headers, builder: BodyBuilder,
    source: NodeId, reports: mut<Reports>): boolean {
    const site = syntax.span(source);
    let pending = new NodeList();
    const seen = new PairIndex();
    pending.append(source);
    while (pending.count() !== 0) {
        const selected = provider(syntax, builder, pending.pop(), reports);
        if (selected === null || selected.definition === null) return false;
        const initializer = selected.definition;
        if (seen.insert(initializer.index(), 0, 0) !== null) continue;
        const kind = syntax.kind(initializer);
        if (kind === "ExternalFunction") {
            const position = headers.external.position(initializer);
            if (position === null || headers.external.at(syntax, initializer, position).affinity() !== "Independent") return false;
            continue;
        }
        appendRow(headers.threadUses, new ThreadUse(site, initializer));
        if (kind !== "Arrow") continue;
        const action = builder.action(initializer);
        if (action === null || action.kind !== "Closure") throw new Error("Missing closure action");
        const captures = action.captures;
        if (captures === null) continue;
        if (!reports.admitWork("access", captures.count(), site)) return false;
        for (let slot: uint32 = 0; slot < captures.count(); slot += 1) {
            const entry = captures.at(slot);
            const projected = builder.action(entry.site);
            if (entry.grant !== "Owned" || projected === null) return false;
            const storage = captureStorage(projected);
            if (headers.types().kind(storage) === "Callable") pending.append(captureSource(entry));
            else if (!headers.permitsThread(storage, "Sendable", reports, site)) return false;
        }
    }
    return true;
}

export function checkTransfer(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: Initialization, site: NodeId, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    const at = syntax.span(site);
    const origin = syntax.span(source);
    const binding = writes.loans === null ? null : writes.loans.position(source);
    if (writes.loans !== null && binding !== null) {
        const loan = writes.loans.binding(binding);
        const selected = loan.filtered(writes, null, at, reports);
        if (reports.stopped()) return false;
        const retained: borrow<List<Support>> = selected ?? loan.sources;
        if (!reports.admitWork("access", rowCount(retained), at)) return false;
        for (let index: uint32 = 0; index < rowCount(retained); index += 1) {
            // A symbolic owned input still gets the structural transfer
            // check below. A local grant cannot cross the cut.
            if (rowAt(retained, index).carried) continue;
            reports.report(Finding.suspension("SUSPEND03", at, origin));
            return false;
        }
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

export function retainPrepared(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: Initialization, cut: NodeId, source: NodeId, reports: mut<Reports>): boolean {
    const actual = builder.action(builder.delivered(syntax, source));
    if (actual === null) throw new Error("Missing prepared operand");
    if (headers.types().kind(actual.type) === "Void") return true;
    if (!checkTransfer(syntax, bindings, headers, builder, owner, writes, cut, source, actual.type, reports)) return false;
    builder.continuations.retain(cut, source, "Prepared");
    return true;
}

export function suspendFinalizers(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: Initialization, cut: NodeId, handlers: Handlers, reports: mut<Reports>): boolean {
    const site = syntax.span(cut);
    for (let depth = handlers.count(); depth > 0; depth -= 1) {
        const current = handlers.at(depth - 1);
        if (!reports.admitWork("flow", 1, site)) return false;
        if (!current.finalizing()) continue;
        if (current.onClose()) {
            reports.report(Finding.release("CLOSE01", site, syntax.span(current.site)));
            return false;
        }
        const held = current.protectedOwner();
        if (held !== null) {
            reports.report(Finding.release("FINISH02", site, syntax.span(held)));
            return false;
        }
        const count = rowCount(current.transfers);
        if (!reports.admitWork("flow", count, site)) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            const exit = rowAt(current.transfers, index).exit;
            if (exit.kind !== "Return" && (exit.kind !== "Throw" || syntax.kind(exit.source) !== "Throw")) continue;
            if (syntax.childCount(exit.source) !== 0 && !retainPrepared(syntax, bindings, headers, builder, owner,
                writes, cut, syntax.child(exit.source, 0), reports)) return false;
        }
    }
    return true;
}

function carried(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, owner: DeclarationId,
    writes: mut<Initialization>, node: NodeId, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    let crossed = writes.crossings(source);
    if (crossed === null) return true;
    if (!checkTransfer(syntax, bindings, headers, builder, owner, writes, node, source, storage, reports)) return false;
    while (crossed !== null) {
        if (!reports.admitWork("flow", 1, syntax.span(node))) return false;
        const row = writes.crossing(crossed);
        builder.continuations.retain(row.cut, source, "Binding");
        crossed = row.previous;
    }
    return true;
}

export function continuation(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, action: Action, reports: mut<Reports>): boolean {
    if (action.kind === "Await" || action.kind === "Yield") {
        const guard = writes.lastGuard();
        if (guard !== null) {
            reports.report(Finding.suspension("SUSPEND03", syntax.span(node), syntax.span(guard)));
            return false;
        }
        return writes.suspend(node, syntax.span(node), reports);
    }
    if (action.kind === "BindLocal" || action.kind === "ReplaceLocal" || action.kind === "InitializeLocal"
        || action.kind === "ConditionalLocalWrite") {
        if (action.access === "Value" || action.kind === "BindLocal") writes.establish(action.local);
        return true;
    }
    if (action.kind === "ReplaceParameter" || action.kind === "InitializeParameter"
        || action.kind === "ConditionalParameterWrite") {
        const source = syntax.parameter(bindings.definition(owner), action.parameter);
        if (headers.parameterAccess(source) === "OwnedArgument") writes.establish(source);
        return true;
    }
    if (action.kind === "ParameterRead" || action.kind === "ParameterCopy" || action.kind === "ParameterPlace") {
        const source = syntax.parameter(bindings.definition(owner), action.parameter);
        if (action.kind === "ParameterPlace" && headers.parameterAccess(source) === "OwnedArgument") return true;
        return carried(syntax, bindings, headers, builder, owner, writes, node, source, action.storage, reports);
    }
    if (action.kind === "LocalPlace") {
        if (action.access === "Value") return true;
        return carried(syntax, bindings, headers, builder, owner, writes, node, action.local, action.storage, reports);
    }
    if (action.kind === "LocalRead" || action.kind === "LocalCopy") {
        return carried(syntax, bindings, headers, builder, owner, writes, node, action.local, action.storage, reports);
    }
    if (action.kind === "Closure") {
        const captures = action.captures;
        if (captures === null) return true;
        if (!reports.admitWork("access", captures.count(), syntax.span(node))) return false;
        for (let slot: uint32 = 0; slot < captures.count(); slot += 1) {
            const root = captures.at(slot).root;
            if (writes.crossings(root) === null) continue;
            const binding = builder.action(root);
            const storage = binding !== null && (binding.kind === "BindLocal" || binding.kind === "DeclareLocal")
                ? binding.storage : headers.typeAt(root);
            if (storage === null) throw new Error("Missing captured root type");
            if (!carried(syntax, bindings, headers, builder, owner, writes, node, root, storage, reports)) return false;
        }
        return true;
    }
    return true;
}

class Invocation {
    readonly definition: NodeId;
    readonly specialization: InstanceId | null;

    constructor(definition: NodeId, specialization: InstanceId | null) {
        this.definition = definition;
        this.specialization = specialization;
    }
}

class Affinity {
    pending: List<Invocation>;
    private readonly visited: PairIndex;
    private readonly released: PairIndex;
    private readonly environments: PairIndex;
    private owned: List<Capture>;
    unproven: NodeId | null;

    constructor() {
        this.pending = createList<Invocation>();
        this.visited = new PairIndex();
        this.released = new PairIndex();
        this.environments = new PairIndex();
        this.owned = createList<Capture>();
        this.unproven = null;
    }

    call(this: mut<Affinity>, definition: NodeId, instance: InstanceId | null): void {
        if (this.visited.insert(definition.index(), instance === null ? 0 : instance.key(), 0) === null) {
            appendRow(this.pending, new Invocation(definition, instance));
        }
    }

    cleanup(this: mut<Affinity>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        source: NodeId, instance: Instance | null, reports: mut<Reports>): boolean {
        const slot = builder.releaseAt(source, instance);
        if (slot === null || slot.kind === "GuardRelease") return true;
        const types = headers.types();
        if (!this.storage(syntax, bindings, headers, builder, source, slot.storage, instance, reports)) return false;
        while (rowCount(this.owned) !== 0) {
            const capture = popRow(this.owned);
            const selected = builder.action(capture.site);
            if (selected === null) throw new Error("Missing captured place");
            const storage = captureStorage(selected);
            const actual = instance === null ? storage : instance.type(types, storage);
            const origin = captureSource(capture);
            if (!this.storage(syntax, bindings, headers, builder, origin, actual, instance, reports)) return false;
        }
        return true;
    }

    private storage(this: mut<Affinity>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        source: NodeId, storage: TypeId, instance: Instance | null, reports: mut<Reports>): boolean {
        const types = headers.types();
        if (types.kind(storage) === "Callable") {
            const selected = provider(syntax, builder, source, reports);
            if (selected === null) return false;
            const target = selected.definition;
            if (target === null) {
                if (this.unproven === null) this.unproven = source;
                return true;
            }
            if (syntax.kind(target) !== "Arrow" || this.environments.insert(target.index(), instance === null ? 0 : instance.id.key(), 0) !== null) return true;
            const closure = builder.action(target);
            if (closure === null || closure.kind !== "Closure") throw new Error("Missing callable environment");
            const captures = closure.captures;
            if (captures === null) return true;
            if (!reports.admitWork("flow", captures.count(), syntax.span(source))) return false;
            for (let index: uint32 = 0; index < captures.count(); index += 1) {
                const entry = captures.at(index);
                if (entry.grant === "Owned") appendRow(this.owned, entry);
            }
            return true;
        }
        let actual = storage;
        if (syntax.kind(source) === "Const" && types.kind(storage) === "Interface") {
            const value = syntax.child(source, syntax.childCount(source) - 1);
            const witness = builder.instances.interfaces.witness(instance === null ? null : instance.id, value);
            if (witness !== null) actual = witness.source;
        }
        if (this.released.insert(actual.index(), 0, 0) !== null) return true;
        const effects = builder.releases.effects(syntax, bindings, headers, builder.substitutions, actual, source, reports);
        if (effects === null || !reports.admitWork("flow", effects.count, syntax.span(source))) return false;
        if (effects.opaquePayload && this.unproven === null) this.unproven = source;
        for (let index: uint32 = 0; index < effects.count; index += 1) {
            const hook = builder.releases.hook(effects, index);
            const key = types.sequence(null, hook.receiver);
            const target = key === null ? null : builder.instances.find(hook.hook, key);
            this.call(bindings.definition(hook.hook), target === null ? null : target.id);
        }
        return true;
    }
}

export function checkAffinity(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    reports: mut<Reports>): boolean {
    const roots = headers.threadUses;
    if (rowCount(roots) === 0 || reports.hasErrors()) return true;
    const skipped = builder.failures.inactive(rowAt(roots, 0).site, reports);
    if (skipped === null) return false;
    const graph = new Affinity();
    for (let index: uint32 = 0; index < rowCount(roots); index += 1) {
        const root = rowAt(roots, index);
        graph.call(root.definition, null);
        while (rowCount(graph.pending) !== 0) {
            const invocation = popRow(graph.pending);
            const source = invocation.definition;
            const instance = builder.instances.resolve(invocation.specialization);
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
                    const linked = builder.instances.target(invocation.specialization, node);
                    if (linked !== null) {
                        graph.call(bindings.definition(linked.declaration), linked.specialization);
                        continue;
                    }
                }
                const selected = invokedDefinition(syntax, builder, node, action, reports);
                if (reports.stopped()) return false;
                if (selected === null) continue;
                const target = selected.definition;
                if (target !== null && syntax.kind(target) !== "ExternalFunction") {
                    graph.call(target, syntax.kind(target) === "Arrow" ? invocation.specialization : null);
                    continue;
                }
                if (target !== null) {
                    const position = headers.external.position(target);
                    if (position !== null && headers.external.at(syntax, target, position).affinity() === "Independent") continue;
                }
                return reports.report(Finding.suspension("SEND01", root.site, syntax.span(node)));
            }
            if (graph.unproven !== null) return reports.report(Finding.suspension("SEND01", root.site, syntax.span(graph.unproven)));
        }
    }
    while (rowCount(roots) > 0) popRow(roots);
    return true;
}
