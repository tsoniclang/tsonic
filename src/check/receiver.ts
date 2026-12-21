import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import { invokedDefinition } from "./failures.js";
import { type Action, selectedSignature } from "./operations.js";

class Source {
    readonly owner: DeclarationId;
    readonly site: NodeId;

    constructor(owner: DeclarationId, site: NodeId) {
        this.owner = owner;
        this.site = site;
    }
}

class Field {
    readonly declaration: DeclarationId;
    readonly rest: Field | null;
    readonly index: uint32;

    constructor(declaration: DeclarationId, rest: Field | null, index: uint32) {
        this.declaration = declaration;
        this.rest = rest;
        this.index = index;
    }
}

class Demand {
    readonly source: Source;
    readonly path: Field | null;

    constructor(source: Source, path: Field | null) {
        this.source = source;
        this.path = path;
    }
}

class ReplacementGraph {
    private readonly positions = new PairIndex();
    private readonly actuals = new List<List<Source>>();
    private readonly reached = new PairIndex();
    private readonly paths = new PairIndex();
    private readonly pending = new List<Demand>();

    private connect(this: mut<ReplacementGraph>, formal: NodeId, source: Source): void {
        const slot = this.actuals.count();
        const prior = this.positions.insert(formal.index(), 0, slot);
        if (prior === null) this.actuals.append(new List<Source>());
        this.actuals.at(prior ?? slot).append(source);
    }

    private through(this: mut<ReplacementGraph>, syntax: Syntax, formal: NodeId, path: Field | null,
        reports: mut<Reports>): boolean {
        const slot = this.positions.lookup(formal.index(), 0);
        if (slot === null) return true;
        const sources = this.actuals.at(slot);
        if (!reports.admitWork("flow", sources.count(), syntax.span(formal))) return false;
        for (let index: uint32 = 0; index < sources.count(); index += 1) {
            this.pending.append(new Demand(sources.at(index), path));
        }
        return true;
    }

    private demand(this: mut<ReplacementGraph>, owner: DeclarationId, site: NodeId, path: Field | null): void {
        this.pending.append(new Demand(new Source(owner, site), path));
    }

    record(this: mut<ReplacementGraph>, syntax: Syntax, headers: Headers, builder: BodyBuilder, source: Source,
        reports: mut<Reports>): boolean {
        const node = source.site;
        const owner = source.owner;
        const action = builder.action(node);
        if (action === null) throw new Error("Missing committed replacement");
        const signature = selectedSignature(action);
        if (signature === null || action.kind === "OperatorUpdate") {
            this.demand(owner, syntax.child(node, 0), null);
            return true;
        }
        const target = invokedDefinition(syntax, builder, node, action, reports);
        if (target === null) return !reports.stopped();
        const types = headers.types();
        const count = types.parameterCount(signature);
        if (!reports.admitWork("flow", count, syntax.span(node))) return false;
        if (action.kind === "MethodCall" && (action.target.access === "Mut" || action.target.access === "Owned")) {
            if (target !== "Dynamic") this.connect(target, new Source(owner, action.target.base));
            else if (action.target.access === "Mut") this.demand(owner, action.target.base, null);
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const mode = types.parameterAccess(signature, slot);
            if (mode === "ReadArgument") continue;
            const argument = syntax.argument(node, slot);
            if (target !== "Dynamic" && syntax.kind(target) !== "ExternalFunction") {
                this.connect(syntax.parameter(target, slot), new Source(owner, argument));
                continue;
            }
            if (mode !== "MutArgument") continue;
            if (target !== "Dynamic") {
                const contract = headers.external.at(syntax, target);
                if (contract !== null && contract.parameter(slot).normalWrite() !== "Replace"
                    && (contract.failure() === "Never" || contract.parameter(slot).failureWrite() !== "Replace")) continue;
            }
            this.demand(owner, argument, null);
        }
        return true;
    }

    solve(this: mut<ReplacementGraph>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
        reports: mut<Reports>): boolean {
        const types = headers.types();
        while (this.pending.count() !== 0) {
            const demand = this.pending.pop();
            const owner = demand.source.owner;
            const site = builder.delivered(syntax, demand.source.site);
            if (!reports.admitWork("flow", 1, syntax.span(site))) return false;
            const path = demand.path;
            const index = path === null ? 0 : path.index;
            if (this.reached.insert(site.index(), index, 0) !== null) continue;
            const action = builder.action(site);
            if (action === null) throw new Error("Missing selected mutation source");
            switch (action.kind) {
                case "Receiver": {
                    const definition = bindings.definition(owner);
                    const role = bindings.decorator(owner);
                    if (path === null && role !== null) {
                        reports.report(Finding.release(role.kind === "DropDecorator" ? "DROP03" : "FINISH03",
                            syntax.span(site), syntax.span(definition)));
                        return false;
                    }
                    if (!this.through(syntax, definition, path, reports)) return false;
                    continue;
                }
                case "ParameterPlace": case "ParameterRead":
                    if (!this.through(syntax, syntax.parameter(bindings.definition(owner), action.parameter), path, reports)) return false;
                    continue;
                case "LocalPlace": case "LocalRead": {
                    const local = action.local;
                    if (syntax.kind(local) === "ArrowParameter") {
                        if (!this.through(syntax, local, path, reports)) return false;
                        continue;
                    }
                    if (path === null && action.access !== "Mut") continue;
                    if (builder.action(local)?.kind === "BindLocal") {
                        this.demand(owner, syntax.child(local, syntax.childCount(local) - 1), path);
                    }
                    continue;
                }
                case "FieldPlace": case "FieldRead": {
                    const field = action.field;
                    if (path === null && headers.loanAccess(bindings, syntax.fieldType(bindings.definition(field))) !== "Mut") continue;
                    const next = this.paths.count() + 1;
                    const key = this.paths.insert(field.index(), index, next) ?? next;
                    this.demand(owner, syntax.child(site, 0), new Field(field, path, key));
                    continue;
                }
                case "ExplicitMove": case "ExplicitCopy":
                    if (path !== null) this.demand(owner, syntax.argument(site, 0), path);
                    continue;
                case "Conditional": case "Coalesce": {
                    const count = syntax.childCount(site);
                    if (action.outcome === "Then" || action.outcome === "Either") this.demand(owner, syntax.child(site, count - 2), path);
                    if (action.outcome === "Else" || action.outcome === "Either") this.demand(owner, syntax.child(site, count - 1), path);
                    continue;
                }
                case "IndexRead": case "IndexPlace":
                    if (path !== null) this.demand(owner, syntax.child(site, 0), path);
                    continue;
                case "FixedArrayElements": {
                    const count = syntax.argumentCount(site);
                    if (!reports.admitWork("flow", count, syntax.span(site))) return false;
                    for (let slot: uint32 = 0; slot < count; slot += 1) this.demand(owner, syntax.argument(site, slot), path);
                    continue;
                }
            }
            const signature = selectedSignature(action);
            if (signature === null) continue;
            const result = types.resultBinding(signature);
            if (path === null && result.access !== "Mut") continue;
            if (!reports.admitWork("flow", result.count(), syntax.span(site))) return false;
            for (let slot: uint32 = 0; slot < result.count(); slot += 1) {
                const origin = result.at(slot);
                if (!reports.admitWork("flow", origin.fieldCount(), syntax.span(site))) return false;
                let rest = path;
                let step: uint32 = 0;
                while (step < origin.fieldCount() && rest !== null && rest.declaration.index() === origin.field(step).index()) {
                    step += 1;
                    rest = rest.rest;
                }
                if (step !== origin.fieldCount()) continue;
                if (origin.parameter !== null) this.demand(owner, syntax.argument(site, origin.parameter), rest);
                else if (action.kind === "MethodCall") this.demand(owner, action.target.base, rest);
            }
        }
        return true;
    }
}

export class Replacements {
    private readonly operations = new List<Source>();

    mark(): uint32 { return this.operations.count(); }

    rewind(this: mut<Replacements>, mark: uint32): void {
        while (this.operations.count() > mark) this.operations.pop();
    }

    observe(this: mut<Replacements>, syntax: Syntax, headers: Headers, owner: DeclarationId,
        node: NodeId, action: Action, reports: mut<Reports>): boolean {
        switch (action.kind) {
            case "ReplaceLocal": case "ConditionalLocalWrite":
            case "ReplaceParameter": case "ConditionalParameterWrite":
            case "ReplaceField": case "OperatorUpdate": break;
            case "SourceCall": case "ExternalCall": case "ValueCall": case "Construct": case "MethodCall": {
                const signature = selectedSignature(action);
                if (signature === null || (!headers.types().hasNonReadInput(signature)
                    && (action.kind !== "MethodCall" || action.target.access === "Static" || action.target.access === "Read"))) return true;
                break;
            }
            default: return true;
        }
        if (!reports.admitWork("flow", 1, syntax.span(node))) return false;
        this.operations.append(new Source(owner, node));
        return true;
    }

    close(this: mut<Replacements>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
        reports: mut<Reports>): boolean {
        if (this.operations.count() === 0 || reports.hasErrors()) return true;
        const graph = new ReplacementGraph();
        for (let index: uint32 = 0; index < this.operations.count(); index += 1) {
            if (!graph.record(syntax, headers, builder, this.operations.at(index), reports)) return false;
        }
        this.rewind(0);
        return graph.solve(syntax, bindings, headers, builder, reports);
    }
}
