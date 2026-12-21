import { scalarOwner } from "../evaluate/frame.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { HeaderId } from "../signatures/inputs.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { LocalFlow } from "./locals.js";

function moduleInput(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, owner: DeclarationId,
    site: NodeId, domain: TypeId, reports: mut<Reports>): TypeId | "Unavailable" | null {
    if (headers.resolved(owner) && headers.declaredType(owner).index() !== domain.index()) return null;
    const action = builder.action(syntax.definition(owner.index()));
    if (action === null) {
        builder.preparation.need(syntax, owner, site, reports, null);
        return "Unavailable";
    }
    if (action.kind !== "ModuleConstant" || action.type.index() !== domain.index()) return null;
    const value = action.value;
    return value === true || value === false || (value !== "Absence" && value.kind === "Number")
        ? headers.types().constant(value) : null;
}

export function prepareHeader(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    key: HeaderId, reports: mut<Reports>): boolean {
    while (true) {
        const input = headers.inputs.current(key);
        if (input === null) return headers.resume(bindings, key, reports);
        const site = input.site;
        if (!reports.admitWork("dependency", 1, syntax.span(site))) return false;
        if (input.header !== null) {
            const target = headers.inputs.task(input.header);
            if (target.failed || !builder.preparation.requireTask(syntax, target, site, reports)) return false;
        } else {
            const targetInput = bindings.staticInput(site);
            if (targetInput === null) throw new Error("Missing static input");
            const domain = headers.inputDomain(targetInput);
            if (domain === null) return false;
            if (input.constant === null) throw new Error("Missing constant prerequisite");
            const term = moduleInput(syntax, headers, builder, input.constant, site, domain, reports);
            if (term === "Unavailable") return false;
            if (term === null) {
                reports.report(Finding.staticArgument(syntax.span(site), targetInput.binder === null ? null : syntax.span(targetInput.binder)));
                return false;
            }
            headers.formation().annotations.assign(site, term);
        }
        headers.inputs.edit(key).next += 1;
    }
}

export function namedInput(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    site: NodeId, domain: TypeId, reports: mut<Reports>): TypeId | "Unavailable" | null {
    const input = builder.inputSource(site);
    if (input === null) return headers.typeAt(site);
    if (input.kind === "Parameter") return null;
    const types = headers.types();
    if (input.kind === "Constant") return moduleInput(syntax, headers, builder, input.owner, site, domain, reports);
    let local = input.declaration;
    while (true) {
        if (!reports.admitWork("dependency", 1, syntax.span(site))) return "Unavailable";
        const binding = builder.action(local);
        if (binding === null || binding.kind !== "BindLocal" || binding.type.index() !== domain.index()
            || !scalarOwner(syntax, types, binding, builder.instances, null)) return null;
        const root = syntax.child(local, syntax.childCount(local) - 1);
        const action = builder.action(syntax.ungroup(root));
        if (action !== null && action.kind === "StaticRead") return action.variable;
        if (action !== null && (action.kind === "LocalRead" || action.kind === "LocalCopy")) {
            local = action.local;
            continue;
        }
        const fact = locals.constants().query(syntax, builder, types, root, reports, "Operand");
        if (fact === null) return "Unavailable";
        if (fact === "Dynamic" || fact === "Fault" || fact === "Absence") return null;
        return fact === true || fact === false || fact.kind === "Number" ? types.constant(fact) : null;
    }
}

function formInput(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    root: NodeId, reports: mut<Reports>): boolean {
    const formation = headers.formation();
    const range = formation.deferred(root);
    if (range === null) return true;
    if (!reports.admitWork("headers", range.end - root.index(), syntax.span(root))) return false;
    formation.open(range);
    const types = headers.types();
    for (let slot: uint32 = 0; slot < range.count; slot += 1) {
        const input = formation.input(range, slot);
        const targetInput = bindings.staticInput(input);
        if (targetInput === null) throw new Error("Missing declared input");
        const domain = headers.inputDomain(targetInput);
        if (domain === null) return false;
        const source = builder.inputSource(input);
        if (!builder.preparation.trial() && source !== null && source.kind === "Local" && syntax.kind(source.declaration) === "Const"
            && !locals.writes.readableLocal(source.declaration, true)) {
            reports.report(Finding.local("LOCAL01", syntax.span(input), syntax.span(syntax.child(source.declaration, 0))));
            return false;
        }
        const term = namedInput(syntax, headers, builder, locals, input, domain, reports);
        if (term === "Unavailable") return false;
        if (term === null) {
            reports.report(Finding.staticArgument(syntax.span(input), targetInput.binder === null ? null : syntax.span(targetInput.binder)));
            return false;
        }
        formation.annotations.assign(input, term);
    }
    return formation.resume(syntax, bindings, types, range, reports);
}

export function prepareInputs(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    node: NodeId, reports: mut<Reports>): boolean {
    if (!headers.formation().hasDeferred()) return true;
    const kind = syntax.kind(node);
    if (kind === "Arrow") {
        for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
            if (!formInput(syntax, bindings, headers, builder, locals, syntax.parameter(node, slot), reports)) return false;
        }
        const result = syntax.arrowResult(node);
        return result === null || formInput(syntax, bindings, headers, builder, locals, result, reports);
    }
    if (kind === "Let" || kind === "Const" || kind === "UninitializedLet") {
        const root = syntax.localType(node);
        return root === null || formInput(syntax, bindings, headers, builder, locals, root, reports);
    }
    const list = kind === "Construct" ? syntax.child(node, 0) : kind === "Call" ? syntax.typeArguments(node) : null;
    if (list === null) return true;
    for (let index: uint32 = kind === "Construct" ? 1 : 0; index < syntax.childCount(list); index += 1) {
        if (!formInput(syntax, bindings, headers, builder, locals, syntax.child(list, index), reports)) return false;
    }
    return true;
}
