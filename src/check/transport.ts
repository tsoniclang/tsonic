import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { ThreadUse } from "../signatures/threads.js";
import { callableSource, selectedInvocation } from "./failures.js";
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
    if (syntax.kind(initializer) !== "Arrow") {
        headers.threadUses.append(new ThreadUse(site, syntax.body(initializer)));
        return true;
    }
    const action = builder.action(initializer);
    if (action?.kind !== "Closure") throw new Error("Missing closure action");
    headers.threadUses.append(new ThreadUse(site, syntax.arrowBody(initializer)));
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
    owner: DeclarationId, site: NodeId, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    const at = syntax.span(site);
    const origin = syntax.span(source);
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
    if (writes.loans?.carries(source)) {
        reports.report(Finding.suspension("SUSPEND03", syntax.span(node), syntax.span(source)));
        return false;
    }
    if (!checkTransfer(syntax, bindings, headers, builder, owner, node, source, storage, reports)) return false;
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

export function checkAffinity(syntax: Syntax, headers: Headers, builder: BodyBuilder,
    reports: mut<Reports>): boolean {
    const roots = headers.threadUses;
    if (roots.count() === 0 || reports.hasErrors()) return true;
    const skipped = builder.failures.inactive(roots.at(0).site, reports);
    if (skipped === null) return false;
    const seen = new PairIndex();
    const pending = new List<NodeId>();
    for (let index: uint32 = 0; index < roots.count(); index += 1) {
        const root = roots.at(index);
        pending.append(root.body);
        while (pending.count() !== 0) {
            const body = pending.pop();
            if (seen.insert(body.index(), 0, 0) !== null) continue;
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
                const target = selectedInvocation(syntax, builder, node, action, reports);
                if (reports.stopped()) return false;
                if (target === null) continue;
                if (target !== "Dynamic" && syntax.kind(target) !== "ExternalFunction") {
                    pending.append(target);
                    continue;
                }
                if (target !== "Dynamic" && headers.external.at(syntax, target)?.affinity() === "Independent") continue;
                reports.report(Finding.suspension("SEND01", root.site, syntax.span(node)));
                return false;
            }
        }
    }
    while (roots.count() > 0) roots.pop();
    return true;
}
