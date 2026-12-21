import type { Bindings } from "../binding/scopes.js";
import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { LocalFlow } from "./locals.js";

export function namedInput(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    site: NodeId, domain: TypeId, reports: mut<Reports>): TypeId | "Unavailable" | null {
    const input = builder.inputSource(site);
    if (input === null) return headers.typeAt(site);
    if (input.kind === "Parameter") return null;
    const types = headers.types();
    if (input.kind === "Constant") {
        if (headers.resolved(input.owner) && headers.declaredType(input.owner).index() !== domain.index()) return null;
        const action = builder.action(syntax.definition(input.owner.index()));
        if (action === null) {
            builder.preparation.need(syntax, input.owner, site, reports);
            return "Unavailable";
        }
        if (action.kind !== "ModuleConstant" || action.type.index() !== domain.index()) return null;
        const value = action.value;
        return value === true || value === false || (value !== "Absence" && value.kind === "Number")
            ? types.constant(value) : null;
    }
    const local = input.declaration;
    if (syntax.kind(local) !== "Const" || builder.action(local)?.type.index() !== domain.index()) return null;
    const root = syntax.child(local, syntax.childCount(local) - 1);
    const action = builder.action(syntax.ungroup(root));
    if (action?.kind === "StaticRead") return action.variable;
    const fact = locals.constants().query(syntax, builder, types, root, reports, "Operand");
    if (fact === null) return "Unavailable";
    if (fact === "Dynamic" || fact === "Fault" || fact === "Absence") return null;
    return fact === true || fact === false || fact.kind === "Number" ? types.constant(fact) : null;
}

function formInput(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    root: NodeId, reports: mut<Reports>): boolean {
    const formation = headers.formation();
    const range = formation.deferred(root);
    if (range === null) return true;
    if (!reports.admitWork("headers", range.end - root.index(), syntax.span(root))) return false;
    formation.open(range);
    const types = headers.types();
    for (let slot: uint32 = 0; slot < range.inputs.count(); slot += 1) {
        const input = range.inputs.at(slot);
        const binder = bindings.staticInput(input);
        if (binder === null) throw new Error("Missing declared input");
        const formal = headers.typeAt(binder);
        const domain = formal === null ? null : types.staticDomain(formal);
        if (domain === null) return false;
        const term = namedInput(syntax, headers, builder, locals, input, domain, reports);
        if (term === "Unavailable") return false;
        if (term === null) {
            reports.report(Finding.staticArgument(syntax.span(input), syntax.span(binder)));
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
