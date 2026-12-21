import { checkIndex } from "./indexing.js";
import type { Bindings } from "../binding/scopes.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { shift } from "../model/operators.js";
import type { Initializer } from "./preparation.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { accepts } from "../types/relations.js";
import { checkCount } from "./arithmetic.js";
import type { BodyBuilder } from "./contexts.js";
import { checkStatement } from "./expressions.js";
import { Initialization } from "./initialization.js";
import { LocalFlow } from "./locals.js";
import { ModuleConstant } from "./operations.js";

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

export class ModuleValues {
    readonly requests = new List<NodeId>();
    private counts = new List<NodeId>();
    private facts = new ScalarFacts("Initializers");

    prepare(this: mut<ModuleValues>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        frame: mut<Initializer>, reports: mut<Reports>): boolean {
        const owner = frame.declaration;
        if (headers.inputs.failed(owner)) {
            this.facts.unavailable(syntax.constantValue(bindings.definition(owner)));
            return true;
        }
        const end = bindings.extent(owner);
        const preparation = builder.preparation;
        while (frame.next < end) {
            const site = new NodeId(frame.next);
            if (!reports.admitWork("constant", 1, syntax.span(site))) return false;
            frame.next += 1;
            const form = syntax.kind(site);
            if (form !== "ValueName") {
                if (form === "Index" || form === "ShiftLeft" || form === "ShiftRight") this.counts.append(site);
                continue;
            }
            const target = bindings.expressionValue(syntax, owner, site);
            if (target === "Absence" || target?.kind !== "Constant" || headers.resolved(target.owner)) continue;
            if (syntax.localType(bindings.definition(target.owner)) !== null) continue;
            preparation.needType(syntax, target.owner, site, reports);
            if (reports.stopped() || preparation.pending()) return !reports.stopped();
        }
        const mark = builder.mark();
        const requirements = headers.mark();
        const findings = reports.bodyCheckpoint();
        const count = this.requests.count();
        if (initializer(syntax, bindings, headers, builder, owner, this.requests, reports)) return true;
        if (reports.stopped()) return false;
        const root = syntax.constantValue(bindings.definition(owner));
        if (preparation.pending()) {
            if (!reports.admitWork("bodies", end - root.index(), syntax.span(root))) return false;
            builder.rewind(mark, root.index(), end);
            headers.rewind(requirements);
            reports.abandonBody(findings);
            while (this.requests.count() > count) this.requests.pop();
        } else this.facts.unavailable(root);
        return true;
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

    checkBounds(this: mut<ModuleValues>, syntax: Syntax, headers: Headers, builder: BodyBuilder, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.counts.count(); position += 1) {
            const site = this.counts.at(position);
            const action = builder.action(site);
            if ((action?.kind === "IndexRead" || action?.kind === "IndexCopy") && action.index === "Dynamic"
                && !checkIndex(syntax, builder, headers.types(), this.facts, site, null, reports) && reports.stopped()) return false;
            if (action?.kind === "Arithmetic" && shift(action.operator)
                && !checkCount(syntax, builder, headers.types(), this.facts, site, action, reports) && reports.stopped()) return false;
        }
        return true;
    }
}
