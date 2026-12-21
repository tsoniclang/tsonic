import { NodeList } from "../model/id-lists.js";
import { checkIndex } from "./indexing.js";
import type { Bindings } from "../binding/scopes.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { shift } from "../model/operators.js";
import type { Initializer } from "./preparation.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { checkCount } from "./arithmetic.js";
import type { BodyBuilder } from "./contexts.js";
import { ModuleConstant } from "./operations.js";

export function settleInitializer(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, reports: mut<Reports>): boolean {
    const definition = bindings.definition(owner);
    const annotation = syntax.localType(definition);
    const root = syntax.constantValue(definition);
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
    if (builder.fit(syntax, root, destination, action.type, "Owned", reports)) return true;
    if (!reports.stopped()) reports.report(Finding.mismatch("BODY02", syntax.span(root),
        syntax.span(annotation), types.kind(destination), types.kind(action.type)));
    return false;
}

export class ModuleValues {
    requests: NodeList;
    private counts: NodeList;
    private facts: ScalarFacts;

    constructor() {
        this.requests = new NodeList();
        this.counts = new NodeList();
        this.facts = new ScalarFacts("Initializers", null);
    }

    prepare(this: mut<ModuleValues>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        frame: mut<Initializer>, reports: mut<Reports>): boolean {
        const owner = frame.declaration;
        const end = bindings.extent(owner);
        const preparation = builder.preparation;
        while (frame.next < end) {
            const site = new NodeId(frame.next);
            if (!reports.admitWork("constant", 1, syntax.span(site))) return false;
            frame.next += 1;
            const form = syntax.kind(site);
            if (form !== "ValueName") {
                if (form === "Block" && frame.firstBlock === null) frame.firstBlock = site;
                if (form === "Arrow" && site.index() >= frame.arrowEnd) frame.arrowEnd = syntax.subtreeEnd(site);
                if (site.index() >= frame.arrowEnd && (form === "Index" || form === "ShiftLeft" || form === "ShiftRight")) {
                    this.counts.append(site);
                }
                continue;
            }
            const target = bindings.expressionValue(syntax, owner, site);
            if (target === "Absence" || target === null || target.kind !== "Constant" || headers.resolved(target.owner)) continue;
            if (syntax.localType(bindings.definition(target.owner)) !== null) continue;
            preparation.needType(syntax, target.owner, site, reports, null);
            if (reports.stopped() || preparation.pending()) return !reports.stopped();
        }
        return true;
    }

    unavailable(this: mut<ModuleValues>, root: NodeId): void {
        this.facts.unavailable(root);
    }

    evaluate(this: mut<ModuleValues>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        owner: DeclarationId, reports: mut<Reports>): void {
        const definition = bindings.definition(owner);
        const value = this.facts.require(syntax, builder, headers, definition, reports);
        if (value !== null) builder.decide(definition, new ModuleConstant(headers.declaredType(owner), value));
    }

    request(this: mut<ModuleValues>, syntax: Syntax, headers: Headers, builder: BodyBuilder, site: NodeId,
        reports: mut<Reports>): void {
        this.facts.request(syntax, builder, headers, site, reports);
    }

    checkBounds(this: mut<ModuleValues>, syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.counts.count(); position += 1) {
            const site = this.counts.at(position);
            const action = builder.action(site);
            if (action === null) continue;
            if ((action.kind === "IndexRead" || action.kind === "IndexCopy") && action.dynamic()) {
                if (!checkIndex(syntax, builder, headers.types(), this.facts, site, null, reports) && reports.stopped()) return false;
                continue;
            }
            if (action.kind === "Arithmetic" && shift(action.operator)
                && !checkCount(syntax, builder, headers.types(), this.facts, site, action, reports) && reports.stopped()) return false;
        }
        return true;
    }
}
