import type { Bindings } from "../binding/scopes.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { shift } from "../model/operators.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { accepts } from "../types/relations.js";
import { checkCount } from "./arithmetic.js";
import type { BodyBuilder } from "./contexts.js";
import { checkStatement } from "./expressions.js";
import { Initialization } from "./initialization.js";
import { LocalFlow } from "./locals.js";
import { ModuleConstant } from "./operations.js";

class Demand {
    readonly owner: DeclarationId;
    readonly end: uint32;
    next: uint32;

    constructor(syntax: Syntax, bindings: Bindings, owner: DeclarationId) {
        this.owner = owner;
        this.end = bindings.extent(owner);
        this.next = syntax.constantValue(bindings.definition(owner)).index();
    }
}

function cycle(syntax: Syntax, bindings: Bindings, stack: List<Demand>, reports: mut<Reports>): void {
    const request = syntax.span(bindings.nameNode(stack.at(0).owner));
    if (!reports.admitWork("constant", stack.count(), request)) return;
    const trail = new List<Span>();
    for (let position: uint32 = 1; position < stack.count(); position += 1) {
        trail.append(syntax.span(new NodeId(stack.at(position).next - 1)));
    }
    reports.report(Finding.constant("CONST01", request, syntax.span(new NodeId(stack.at(0).next - 1)), trail));
}

function initializer(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, requests: mut<List<NodeId>>, reports: mut<Reports>): boolean {
    const definition = bindings.definition(owner);
    const annotation = syntax.localType(definition);
    if (annotation !== null && !headers.resolved(owner)) return false;
    const root = syntax.constantValue(definition);
    const locals = new LocalFlow(new Initialization(null, syntax));
    if (checkStatement(syntax, bindings, headers, owner, builder, root, locals, reports, requests) === null) return false;
    const action = builder.action(root);
    if (action === null) throw new Error("Missing constant initializer");
    const types = headers.types();
    if (annotation === null) {
        if (types.kind(action.type) === "Void") {
            reports.report(Finding.local("LOCAL03", syntax.span(root), syntax.span(bindings.nameNode(owner))));
            return false;
        }
        headers.inferConstant(owner, action.type);
        return true;
    }
    const destination = headers.declaredType(owner);
    if (accepts(types, destination, action.type, reports, syntax.span(root))) return true;
    if (!reports.stopped()) reports.report(Finding.mismatch("BODY02", syntax.span(root),
        syntax.span(annotation), types.kind(destination), types.kind(action.type)));
    return false;
}

function checkTypes(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    constants: List<DeclarationId>, facts: mut<ScalarFacts>, counts: mut<List<NodeId>>, requests: mut<List<NodeId>>, reports: mut<Reports>): boolean {
    const stack = new List<Demand>();
    const seen = new PairIndex();
    for (let position: uint32 = 0; position < constants.count(); position += 1) {
        const owner = constants.at(position);
        if (seen.insert(owner.index(), 0, 0) !== null) continue;
        stack.append(new Demand(syntax, bindings, owner));
        while (stack.count() !== 0) {
            const frame = stack.at(stack.count() - 1);
            if (frame.next === frame.end) {
                if (!initializer(syntax, bindings, headers, builder, frame.owner, requests, reports)) {
                    if (reports.stopped()) return false;
                    facts.unavailable(syntax.constantValue(bindings.definition(frame.owner)));
                }
                seen.insert(frame.owner.index(), 1, 0);
                stack.pop();
                continue;
            }
            const site = new NodeId(frame.next);
            if (!reports.admitWork("constant", 1, syntax.span(site))) return false;
            frame.next += 1;
            const form = syntax.kind(site);
            if (form !== "ValueName") {
                if (form === "ShiftLeft" || form === "ShiftRight") counts.append(site);
                continue;
            }
            const target = bindings.expressionValue(syntax, frame.owner, site);
            if (target === "Absence" || target?.kind !== "Constant" || headers.resolved(target.owner)) continue;
            if (syntax.localType(bindings.definition(target.owner)) !== null || seen.lookup(target.owner.index(), 1) !== null) continue;
            if (seen.insert(target.owner.index(), 0, 0) !== null) {
                cycle(syntax, bindings, stack, reports);
                if (reports.stopped()) return false;
                continue;
            }
            stack.append(new Demand(syntax, bindings, target.owner));
        }
    }
    return true;
}

export class ModuleValues {
    readonly requests = new List<NodeId>();
    private counts = new List<NodeId>();
    private facts = new ScalarFacts("Initializers");

    prepare(this: mut<ModuleValues>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        constants: List<DeclarationId>, reports: mut<Reports>): boolean {
        return checkTypes(syntax, bindings, headers, builder, constants, this.facts, this.counts, this.requests, reports);
    }

    evaluate(this: mut<ModuleValues>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        owner: DeclarationId, reports: mut<Reports>): void {
        const definition = bindings.definition(owner);
        const value = this.facts.require(syntax, builder, headers.types(), definition, reports);
        if (value !== null) builder.decide(definition, new ModuleConstant(headers.declaredType(owner), value));
    }

    request(this: mut<ModuleValues>, syntax: Syntax, headers: Headers, builder: BodyBuilder, site: NodeId,
        reports: mut<Reports>): void {
        this.facts.request(syntax, builder, headers.types(), site, reports);
    }

    checkShifts(this: mut<ModuleValues>, syntax: Syntax, headers: Headers, builder: BodyBuilder, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.counts.count(); position += 1) {
            const site = this.counts.at(position);
            const action = builder.action(site);
            if (action?.kind === "Arithmetic" && shift(action.operator)
                && !checkCount(syntax, builder, headers.types(), this.facts, site, action, reports) && reports.stopped()) return false;
        }
        return true;
    }
}
