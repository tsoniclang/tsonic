import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Origin } from "../types/origins.js";
import type { Initialization } from "./initialization.js";
import type { Support } from "./loans.js";
import type { BodyBuilder } from "./contexts.js";
import { invokedDefinition } from "./failures.js";
import { type Action, selectedSignature } from "./operations.js";

class Source {
    readonly kind: "Source";
    readonly owner: DeclarationId;
    readonly site: NodeId;

    constructor(owner: DeclarationId, site: NodeId) {
        this.kind = "Source";
        this.owner = owner;
        this.site = site;
    }
}

class Holding {
    readonly kind: "Holding";
    readonly site: NodeId;
    readonly sources: List<Support>;
    readonly count: uint32;

    constructor(site: NodeId, sources: List<Support>) {
        this.kind = "Holding";
        this.site = site;
        this.sources = sources;
        // The active prefix can grow when a later statement installs
        // a new backing. A use observes only the current alternatives.
        this.count = rowCount(sources);
    }
}

type Path = Field | "Carried" | null;

function key(path: Path): uint32 {
    return path === null ? 0 : path === "Carried" ? 1 : path.index;
}

class Field {
    readonly declaration: DeclarationId;
    readonly rest: Path;
    readonly index: uint32;

    constructor(declaration: DeclarationId, rest: Path, index: uint32) {
        this.declaration = declaration;
        this.rest = rest;
        this.index = index;
    }
}

function remaining(path: Path, origin: Origin | null): Path | "Disjoint" {
    if (origin === null) return path;
    let rest = path;
    for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) {
        if (rest === "Carried") return rest;
        if (rest === null || rest.declaration.index() !== origin.field(step).index()) return "Disjoint";
        rest = rest.rest;
    }
    return rest;
}

class Demand {
    readonly source: Source;
    readonly path: Path;

    constructor(source: Source, path: Path) {
        this.source = source;
        this.path = path;
    }
}

class ReplacementGraph {
    private readonly positions: PairIndex;
    private actuals: List<List<Source>>;
    private readonly reached: PairIndex;
    private readonly paths: PairIndex;
    private pending: List<Demand>;
    private readonly uses: PairIndex;
    private holdings: List<Holding>;

    constructor() {
        this.positions = new PairIndex();
        this.actuals = createList<List<Source>>();
        this.reached = new PairIndex();
        this.paths = new PairIndex();
        this.pending = createList<Demand>();
        this.uses = new PairIndex();
        this.holdings = createList<Holding>();
    }

    private field(this: mut<ReplacementGraph>, field: DeclarationId, path: Path): Field {
        const next = this.paths.count() + 2;
        const index = this.paths.insert(field.index(), key(path), next) ?? next;
        return new Field(field, path, index);
    }

    private connect(this: mut<ReplacementGraph>, formal: NodeId, source: Source): void {
        const slot = rowCount(this.actuals);
        const prior = this.positions.insert(formal.index(), 0, slot);
        if (prior === null) appendRow(this.actuals, createList<Source>());
        appendRow(editRow(this.actuals, prior ?? slot), source);
    }

    private through(this: mut<ReplacementGraph>, syntax: Syntax, formal: NodeId, path: Path,
        reports: mut<Reports>): boolean {
        const slot = this.positions.lookup(formal.index(), 0);
        if (slot === null) return true;
        const sources = rowAt(this.actuals, slot);
        if (!reports.admitWork("flow", rowCount(sources), syntax.span(formal))) return false;
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            appendRow(this.pending, new Demand(rowAt(sources, index), path));
        }
        return true;
    }

    private demand(this: mut<ReplacementGraph>, owner: DeclarationId, site: NodeId, path: Path): void {
        appendRow(this.pending, new Demand(new Source(owner, site), path));
    }

    record(this: mut<ReplacementGraph>, syntax: Syntax, headers: Headers, builder: BodyBuilder, source: Source | Holding,
        reports: mut<Reports>): boolean {
        if (source.kind === "Holding") {
            this.uses.insert(source.site.index(), 0, rowCount(this.holdings));
            appendRow(this.holdings, source);
            return true;
        }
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

    private trace(this: mut<ReplacementGraph>, syntax: Syntax, owner: DeclarationId, use: Holding, path: Path,
        reports: mut<Reports>): boolean {
        const site = syntax.span(use.site);
        if (!reports.admitWork("flow", use.count, site)) return false;
        for (let slot: uint32 = 0; slot < use.count; slot += 1) {
            let source = editRow(use.sources, slot);
            if (!reports.admitWork("flow", (source.path === null ? 0 : source.path.fieldCount()) + source.place.depth, site)) return false;
            const rest = remaining(path, source.path);
            if (rest === "Disjoint") continue;
            if (source.carried && source.site.index() === source.place.root.index()) {
                // This input may have moved. Follow its original projection
                // to the caller independently of later writes to this slot.
                let input = rest;
                for (let part = source.place; part.parent !== null; part = part.parent) {
                    if (part.field === null) throw new Error("Missing incoming projection");
                    input = this.field(part.field, input);
                }
                if (!this.through(syntax, source.place.root, input, reports)) return false;
            } else if (source.carried) {
                this.demand(owner, source.site, rest);
            } else if (source.exclusive) {
                const common = source.path === null || source.path.shape === "Common";
                this.demand(owner, source.site, common || rest === "Carried" ? null : rest);
            }
        }
        return true;
    }

    solve(this: mut<ReplacementGraph>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
        reports: mut<Reports>): boolean {
        const types = headers.types();
        while (rowCount(this.pending) !== 0) {
            const demand = popRow(this.pending);
            const owner = demand.source.owner;
            const site = builder.delivered(syntax, demand.source.site);
            if (!reports.admitWork("flow", 1, syntax.span(site))) return false;
            const path = demand.path;
            const index = key(path);
            if (this.reached.insert(site.index(), index, 0) !== null) continue;
            const holding = path === null ? null : this.uses.lookup(site.index(), 0);
            if (holding !== null) {
                if (!this.trace(syntax, owner, rowAt(this.holdings, holding), path, reports)) return false;
                continue;
            }
            const action = builder.action(site);
            if (action === null) throw new Error("Missing selected mutation source");
            if (action.kind === "Receiver") {
                const definition = bindings.definition(owner);
                const role = bindings.decorator(owner);
                if (path === null && role !== null) {
                    return reports.report(Finding.release(role.kind === "DropDecorator" ? "DROP03" : "FINISH03",
                        syntax.span(site), syntax.span(definition)));
                }
                if (!this.through(syntax, definition, path, reports)) return false;
                continue;
            }
            if (action.kind === "ParameterPlace" || action.kind === "ParameterRead") {
                if (!this.through(syntax, syntax.parameter(bindings.definition(owner), action.parameter), path, reports)) return false;
                continue;
            }
            if (action.kind === "LocalPlace" || action.kind === "LocalRead") {
                const local = action.local;
                if (syntax.kind(local) === "ArrowParameter") {
                    if (!this.through(syntax, local, path, reports)) return false;
                    continue;
                }
                if (action.access !== "Mut") continue;
                const binding = builder.action(local);
                if (binding !== null && binding.kind === "BindLocal") {
                    this.demand(owner, syntax.child(local, syntax.childCount(local) - 1), path);
                }
                continue;
            }
            if (action.kind === "FieldPlace" || action.kind === "FieldRead") {
                const field = action.field;
                if (path === null && headers.loanAccess(bindings, syntax.fieldType(bindings.definition(field))) !== "Mut") continue;
                this.demand(owner, syntax.child(site, 0), this.field(field, path));
                continue;
            }
            if (action.kind === "ExplicitMove" || action.kind === "ExplicitCopy") {
                if (path !== null) this.demand(owner, syntax.argument(site, 0), path);
                continue;
            }
            if (action.kind === "Conditional" || action.kind === "Coalesce") {
                const count = syntax.childCount(site);
                if (action.outcome === "Then" || action.outcome === "Either") this.demand(owner, syntax.child(site, count - 2), path);
                if (action.outcome === "Else" || action.outcome === "Either") this.demand(owner, syntax.child(site, count - 1), path);
                continue;
            }
            if (action.kind === "IndexRead" || action.kind === "IndexPlace") {
                if (path !== null) this.demand(owner, syntax.child(site, 0), "Carried");
                continue;
            }
            if (action.kind === "FixedArrayElements") {
                const count = syntax.argumentCount(site);
                if (!reports.admitWork("flow", count, syntax.span(site))) return false;
                for (let slot: uint32 = 0; slot < count; slot += 1) this.demand(owner, syntax.argument(site, slot), path);
                continue;
            }
            const signature = selectedSignature(action);
            if (signature === null) continue;
            const result = types.resultBinding(signature);
            if (path === null && result.access !== "Mut") continue;
            if (!reports.admitWork("flow", result.count(), syntax.span(site))) return false;
            for (let slot: uint32 = 0; slot < result.count(); slot += 1) {
                const origin = result.at(slot);
                if (!reports.admitWork("flow", origin.fieldCount(), syntax.span(site))) return false;
                const selected = remaining(path, origin);
                if (selected === "Disjoint") continue;
                let rest: Path = origin.shape === "Common" ? "Carried" : selected;
                if (origin.carried) {
                    const depth = origin.inputDepth;
                    if (depth === null) rest = "Carried";
                    else {
                        const first = origin.fieldCount() - depth;
                        for (let end = origin.fieldCount(); end > first; end -= 1) rest = this.field(origin.field(end - 1), rest);
                    }
                } else if (rest === "Carried") {
                    if (origin.access !== "Mut") continue;
                    rest = null;
                }
                if (origin.parameter !== null) this.demand(owner, syntax.argument(site, origin.parameter), rest);
                else if (action.kind === "MethodCall") this.demand(owner, action.target.base, rest);
            }
        }
        return true;
    }
}

export class Replacements {
    private operations: List<Source | Holding>;

    constructor() {
        this.operations = createList<Source | Holding>();
    }

    mark(): uint32 { return rowCount(this.operations); }

    rewind(this: mut<Replacements>, mark: uint32): void {
        while (rowCount(this.operations) > mark) popRow(this.operations);
    }

    private hold(this: mut<Replacements>, syntax: Syntax, writes: Initialization, node: NodeId, root: NodeId,
        reports: mut<Reports>): boolean {
        const site = syntax.span(node);
        if (writes.loans === null && !writes.captured(root)) return true;
        const scope = writes.loanScope(root, site, reports);
        if (scope === null || scope.loans === null) return !reports.stopped();
        const sources = scope.loans.carried(scope, root, site, reports, null);
        if (sources === null || !reports.admitWork("flow", 1, site)) return false;
        appendRow(this.operations, new Holding(node, sources));
        return true;
    }

    observe(this: mut<Replacements>, syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
        writes: Initialization, node: NodeId, action: Action, reports: mut<Reports>): boolean {
        if (action.kind === "LocalRead" || action.kind === "LocalCopy") {
            return action.access !== "Value" || this.hold(syntax, writes, node, action.local, reports);
        }
        if (action.kind === "ParameterRead" || action.kind === "ParameterCopy") {
            return this.hold(syntax, writes, node, syntax.parameter(bindings.definition(owner), action.parameter), reports);
        }
        if (action.kind === "SourceCall" || action.kind === "ExternalCall" || action.kind === "ValueCall"
            || action.kind === "Construct" || action.kind === "MethodCall") {
            const signature = selectedSignature(action);
            if (signature === null || (!headers.types().hasNonReadInput(signature)
                && (action.kind !== "MethodCall" || action.target.access === "Static" || action.target.access === "Read"))) return true;
        } else if (action.kind !== "ReplaceLocal" && action.kind !== "ConditionalLocalWrite" && action.kind !== "ReplaceParameter"
            && action.kind !== "ConditionalParameterWrite" && action.kind !== "ReplaceField" && action.kind !== "OperatorUpdate") return true;
        if (!reports.admitWork("flow", 1, syntax.span(node))) return false;
        appendRow(this.operations, new Source(owner, node));
        return true;
    }

    close(this: mut<Replacements>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
        reports: mut<Reports>): boolean {
        if (rowCount(this.operations) === 0 || reports.hasErrors()) return true;
        const graph = new ReplacementGraph();
        for (let index: uint32 = 0; index < rowCount(this.operations); index += 1) {
            if (!graph.record(syntax, headers, builder, rowAt(this.operations, index), reports)) return false;
        }
        this.rewind(0);
        return graph.solve(syntax, bindings, headers, builder, reports);
    }
}
