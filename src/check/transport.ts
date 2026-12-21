import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { Action } from "./operations.js";

function independentClosure(syntax: Syntax, headers: Headers, builder: BodyBuilder,
    source: NodeId, reports: mut<Reports>): boolean {
    if (syntax.kind(source) !== "Const") return false;
    let initializer = syntax.ungroup(syntax.child(source, syntax.childCount(source) - 1));
    let action = builder.action(initializer);
    if (action?.kind === "MoveClosure") {
        initializer = syntax.ungroup(syntax.argument(initializer, 0));
        action = builder.action(initializer);
    }
    if (action?.kind === "FunctionValue") return true;
    if (action?.kind === "ExternalValue") return headers.external.contract(syntax, action.declaration)?.affinity() === "Independent";
    if (action?.kind !== "Closure") return false;
    const captures = action.captures;
    if (captures === null) return true;
    const site = syntax.span(source);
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
    if (!writes.crossed(source)) return true;
    if (writes.loans?.carries(source)) {
        reports.report(Finding.suspension("SUSPEND03", syntax.span(node), syntax.span(source)));
        return false;
    }
    return checkTransfer(syntax, bindings, headers, builder, owner, node, source, storage, reports);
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
            return writes.suspend(syntax.span(node), reports);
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
                if (!writes.crossed(root)) continue;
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
