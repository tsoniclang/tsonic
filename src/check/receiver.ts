import { legacyArgument, legacyArgumentCount, legacyFieldType, legacyKind, legacyParameter,
    formArrowParameter, formExternalFunction } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { issueDROP03, issueFINISH03 } from "../diagnostics/codes.js";
import { actBindLocal, actCoalesce, actConditional, actConditionalLocalWrite, actConditionalParameterWrite,
    actConstruct, actExplicitCopy, actExplicitMove, actExternalCall, actFieldPlace, actFieldRead,
    actFixedArrayElements, actIndexPlace, actIndexRead, actLocalCopy, actLocalPlace, actLocalRead, actMethodCall,
    actOperatorUpdate, actParameterCopy, actParameterPlace, actParameterRead, actReceiver, actReplaceField,
    actReplaceLocal, actReplaceParameter, actSourceCall, actValueCall } from "./action-kinds.js";
import { type DeclarationList } from "../base/id-lists.js";
import type { Span } from "../source/span.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, type DeclarationDomain } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { ResultBinding } from "../types/origins.js";
import type { Initialization } from "./initialization.js";
import type { Support } from "./loans.js";
import type { BodyBuilder } from "./contexts.js";
import { invokedDefinition } from "./failures.js";
import { selectedSignature } from "./call-targets.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";

class Source implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly site: NodeId;

    constructor(owner: DeclarationId, site: NodeId) {
        this.owner = owner;
        this.site = site;
    }
}

class Backing {
    readonly site: NodeId;
    readonly root: NodeId;
    readonly depth: uint32;
    readonly carried: boolean;
    readonly exclusive: boolean;
    readonly common: boolean;
    readonly start: uint32;
    readonly input: uint32;
    readonly end: uint32;

    constructor(source: Support, start: uint32, input: uint32, end: uint32) {
        this.site = source.site;
        this.root = source.place.root;
        this.depth = source.place.depth;
        this.carried = source.carried;
        this.exclusive = source.exclusive;
        this.common = source.path === null || source.path.common;
        this.start = start;
        this.input = input;
        this.end = end;
    }
}

class Backings {
    readonly stable: boolean;
    rows: List<Backing>;
    private fields: DeclarationList | null;

    constructor(stable: boolean) {
        this.stable = stable;
        this.rows = createList<Backing>();
        this.fields = null;
    }

    field(index: uint32): DeclarationId {
        if (this.fields === null) throw new Error("Missing backing path");
        return this.fields.at(index);
    }

    record(this: mut<Backings>, scope: Initialization, sources: List<Support>, site: Span, reports: mut<Reports>): boolean {
        const count = rowCount(sources);
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const source = rowAt(sources, slot);
            const path = source.path;
            const original = source.carried && source.site.position === source.place.root.position;
            const length: uint32 = path === null ? 0 : path.fieldCount();
            const depth: uint32 = original ? source.place.depth : 0;
            if (length === 0 && depth === 0) {
                appendRow(this.rows, new Backing(source, 0, 0, 0));
                continue;
            }
            if (!reports.admitWork(chargeFlow, length, site) || !reports.admitWork(chargeFlow, depth, site)) return false;
            if (this.fields === null) this.fields = new IdList<DeclarationDomain>();
            const start = this.fields.count();
            if (path !== null) {
                for (let step: uint32 = 0; step < length; step += 1) this.fields.append(scope.placeTable().supportField(path, step));
            }
            const input = this.fields.count();
            if (original) {
                for (let part = source.place; part.parent !== null; part = scope.placeTable().at(part.parent)) {
                    if (part.field === null) throw new Error("Missing incoming projection");
                    this.fields.append(part.field);
                }
            }
            appendRow(this.rows, new Backing(source, start, input, this.fields.count()));
        }
        return true;
    }
}

class Observation {
    readonly owner: DeclarationId;
    readonly site: NodeId;
    readonly saved: Backings | null;
    readonly prior: uint32 | null;

    constructor(owner: DeclarationId, site: NodeId, saved: owned<Backings | null>, prior: uint32 | null) {
        this.owner = owner;
        this.site = site;
        this.saved = move(saved);
        this.prior = prior;
    }
}

class Path implements ImplicitlyCopyable {
    readonly key: uint32;

    constructor(key: uint32) { this.key = key; }

    whole(): boolean { return this.key === 0; }
    carried(): boolean { return this.key === 1; }
}

const whole = new Path(0);
const carried = new Path(1);

function suffix(key: uint32): Path {
    return key === whole.key ? whole : key === carried.key ? carried : new Path(key);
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
    private positions: PairIndex;
    private actuals: List<List<Source>>;
    private reached: PairIndex;
    private paths: PairIndex;
    private pending: List<Demand>;
    private uses: PairIndex;

    constructor() {
        this.positions = new PairIndex();
        this.actuals = createList<List<Source>>();
        this.reached = new PairIndex();
        this.paths = new PairIndex();
        this.pending = createList<Demand>();
        this.uses = new PairIndex();
    }

    private field(this: mut<ReplacementGraph>, field: DeclarationId, path: Path): Path {
        // The two terminal keys precede the first pair. Every new pair
        // has an admitted flow step after project and body admission.
        const next = this.paths.count() + 2;
        return new Path(this.paths.insert(field.position, path.key, next) ?? next);
    }

    private step(key: uint32, field: DeclarationId): uint32 | null {
        if (key === whole.key || this.paths.leftAt(key - 2) !== field.position) return null;
        return this.paths.rightAt(key - 2);
    }

    private remaining(path: Path, binding: ResultBinding, slot: uint32): Path | null {
        const origin = binding.at(slot);
        if (origin.fieldCount() === 0) return path;
        let key = path.key;
        for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) {
            if (key === carried.key) return carried;
            const next = this.step(key, binding.field(slot, step));
            if (next === null) return null;
            key = next;
        }
        return suffix(key);
    }

    private connect(this: mut<ReplacementGraph>, formal: NodeId, source: Source): void {
        const slot = rowCount(this.actuals);
        const prior = this.positions.insert(formal.position, 0, slot);
        if (prior === null) appendRow(this.actuals, createList<Source>());
        appendRow(editRow(this.actuals, prior ?? slot), source);
    }

    private through(this: mut<ReplacementGraph>, syntax: Syntax, formal: NodeId, path: Path,
        reports: mut<Reports>): boolean {
        const slot = this.positions.lookup(formal.position, 0);
        if (slot === null) return true;
        const sources = rowAt(this.actuals, slot);
        if (!reports.admitWork(chargeFlow, rowCount(sources), syntax.span(formal))) return false;
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            appendRow(this.pending, new Demand(rowAt(sources, index), path));
        }
        return true;
    }

    private demand(this: mut<ReplacementGraph>, owner: DeclarationId, site: NodeId, path: Path): void {
        appendRow(this.pending, new Demand(new Source(owner, site), path));
    }

    record(this: mut<ReplacementGraph>, syntax: Syntax, headers: Headers, builder: BodyBuilder, source: Observation,
        position: uint32, reports: mut<Reports>): boolean {
        if (source.saved !== null || source.prior !== null) {
            this.uses.insert(source.site.position, 0, source.prior ?? position);
            return true;
        }
        const node = source.site;
        const owner = source.owner;
        const action = builder.action(node);
        if (action === null) throw new Error("Missing committed replacement");
        const signature = selectedSignature(builder.output.ops, action);
        if (signature === null || action.kind.same(actOperatorUpdate)) {
            this.demand(owner, syntax.child(node, 0), whole);
            return true;
        }
        const selected = invokedDefinition(syntax, builder, node, action, reports);
        if (selected === null) return !reports.stopped();
        const target = selected.definition;
        const types = headers.types();
        const count = types.parameterCount(signature);
        if (!reports.admitWork(chargeFlow, count, syntax.span(node))) return false;
        if (action.kind.same(actMethodCall) && (builder.output.ops.methodCall.get(action).target.mutatesReceiver() || builder.output.ops.methodCall.get(action).target.takesReceiver())) {
            if (target !== null) this.connect(target, new Source(owner, builder.output.ops.methodCall.get(action).target.base));
            else if (builder.output.ops.methodCall.get(action).target.mutatesReceiver()) this.demand(owner, builder.output.ops.methodCall.get(action).target.base, whole);
        }
        const external = target !== null && legacyKind(syntax, target).same(formExternalFunction);
        const binding = target !== null && external ? headers.external.lookup(target) : null;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const mode = types.parameterAccess(signature, slot);
            if (mode.read()) continue;
            const argument = legacyArgument(syntax, node, slot);
            if (target !== null && !external) {
                this.connect(legacyParameter(syntax, target, slot), new Source(owner, argument));
                continue;
            }
            if (!mode.mutable()) continue;
            if (binding !== null) {
                const contract = syntax.external(binding);
                const parameter = contract.parameter(slot);
                if (!parameter.normal.whole()
                    && (!contract.effects.mayFail || !parameter.failure.whole())) continue;
            }
            this.demand(owner, argument, whole);
        }
        return true;
    }

    private trace(this: mut<ReplacementGraph>, syntax: Syntax, owner: DeclarationId, node: NodeId, use: Backings,
        path: Path, reports: mut<Reports>): boolean {
        const site = syntax.span(node);
        const count = rowCount(use.rows);
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const source = rowAt(use.rows, slot);
            if (!reports.admitWork(chargeFlow, source.input - source.start + source.depth, site)) return false;
            let key: uint32 | null = path.key;
            for (let index = source.start; index < source.input; index += 1) {
                if (key === null || key === carried.key) break;
                key = this.step(key, use.field(index));
            }
            if (key === null) continue;
            const rest = key === path.key ? path : suffix(key);
            if (source.carried && source.site.position === source.root.position) {
                // The input may already have moved. Follow its original fields.
                let input = rest;
                for (let index = source.input; index < source.end; index += 1) {
                    input = this.field(use.field(index), input);
                }
                if (!this.through(syntax, source.root, input, reports)) return false;
            } else if (source.carried) {
                this.demand(owner, source.site, rest);
            } else if (source.exclusive) {
                this.demand(owner, source.site, source.common || rest.carried() ? whole : rest);
            }
        }
        return true;
    }

    solve(this: mut<ReplacementGraph>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
        operations: List<Observation>, reports: mut<Reports>): boolean {
        const types = headers.types();
        while (rowCount(this.pending) !== 0) {
            const demand = popRow(this.pending);
            const owner = demand.source.owner;
            const site = builder.delivered(syntax, demand.source.site);
            if (!reports.admitWork(chargeFlow, 1, syntax.span(site))) return false;
            const path = demand.path;
            if (this.reached.insert(site.position, path.key, 0) !== null) continue;
            const holding = path.whole() ? null : this.uses.lookup(site.position, 0);
            if (holding !== null) {
                const saved: borrow<Backings | null> = rowAt(operations, holding).saved;
                if (saved === null) throw new Error("Missing receiver backing");
                if (!this.trace(syntax, owner, site, saved, path, reports)) return false;
                continue;
            }
            const action = builder.action(site);
            if (action === null) throw new Error("Missing selected mutation source");
            if (action.kind.same(actReceiver)) {
                const definition = bindings.definition(owner);
                const role = bindings.decorator(owner);
                if (path.whole() && role !== null) {
                    return reports.report(Finding.plain(role.isDropDecorator() ? issueDROP03 : issueFINISH03,
                        syntax.span(site), syntax.span(definition)));
                }
                if (!this.through(syntax, definition, path, reports)) return false;
                continue;
            }
            if (action.kind.same(actParameterPlace) || action.kind.same(actParameterRead)) {
                if (!this.through(syntax, legacyParameter(syntax, bindings.definition(owner), builder.output.ops.parameter.get(action).parameter), path, reports)) return false;
                continue;
            }
            if (action.kind.same(actLocalPlace) || action.kind.same(actLocalRead)) {
                const local = builder.output.ops.local.get(action).local;
                if (legacyKind(syntax, local).same(formArrowParameter)) {
                    if (!this.through(syntax, local, path, reports)) return false;
                    continue;
                }
                if (!builder.output.ops.local.get(action).access.mutable()) continue;
                const binding = builder.action(local);
                if (binding !== null && binding.kind.same(actBindLocal)) {
                    this.demand(owner, syntax.child(local, syntax.childCount(local) - 1), path);
                }
                continue;
            }
            if (action.kind.same(actFieldPlace) || action.kind.same(actFieldRead)) {
                const field = builder.output.ops.field.get(action).field;
                if (path.whole() && !headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(field))).mutable()) continue;
                const base = syntax.child(site, 0);
                const projection = this.field(field, path);
                this.demand(owner, base, projection);
                continue;
            }
            if (action.kind.same(actExplicitMove) || action.kind.same(actExplicitCopy)) {
                if (!path.whole()) this.demand(owner, legacyArgument(syntax, site, 0), path);
                continue;
            }
            if (action.kind.same(actConditional) || action.kind.same(actCoalesce)) {
                const count = syntax.childCount(site);
                if (builder.output.ops.outcomeOf(action).first) this.demand(owner, syntax.child(site, count - 2), path);
                if (builder.output.ops.outcomeOf(action).second) this.demand(owner, syntax.child(site, count - 1), path);
                continue;
            }
            if (action.kind.same(actIndexRead) || action.kind.same(actIndexPlace)) {
                if (!path.whole()) this.demand(owner, syntax.child(site, 0), carried);
                continue;
            }
            if (action.kind.same(actFixedArrayElements)) {
                const count = legacyArgumentCount(syntax, site);
                if (!reports.admitWork(chargeFlow, count, syntax.span(site))) return false;
                for (let slot: uint32 = 0; slot < count; slot += 1) this.demand(owner, legacyArgument(syntax, site, slot), path);
                continue;
            }
            const signature = selectedSignature(builder.output.ops, action);
            if (signature === null) continue;
            const result = types.resultBinding(signature);
            if (path.whole() && !result.access.mutable()) continue;
            if (!reports.admitWork(chargeFlow, result.count(), syntax.span(site))) return false;
            for (let slot: uint32 = 0; slot < result.count(); slot += 1) {
                const origin = result.at(slot);
                if (!reports.admitWork(chargeFlow, origin.fieldCount(), syntax.span(site))) return false;
                const selected = this.remaining(path, result, slot);
                if (selected === null) continue;
                let rest: Path = origin.shape.common() ? carried : selected;
                if (origin.carried) {
                    const depth = origin.inputDepth;
                    if (depth === null) rest = carried;
                    else {
                        const first = origin.fieldCount() - depth;
                        for (let end = origin.fieldCount(); end > first; end -= 1) rest = this.field(result.field(slot, end - 1), rest);
                    }
                } else if (rest.carried()) {
                    if (!origin.access.mutable()) continue;
                    rest = whole;
                }
                if (origin.parameter !== null) this.demand(owner, legacyArgument(syntax, site, origin.parameter), rest);
                else if (action.kind.same(actMethodCall)) this.demand(owner, builder.output.ops.methodCall.get(action).target.base, rest);
            }
        }
        return true;
    }
}

export class Replacements {
    private operations: List<Observation>;
    private stable: PairIndex | null;

    constructor() {
        this.operations = createList<Observation>();
        this.stable = null;
    }

    mark(): uint32 { return rowCount(this.operations); }

    rewind(this: mut<Replacements>, mark: uint32): void {
        while (rowCount(this.operations) > mark) {
            const use = popRow(this.operations);
            if (use.saved === null || !use.saved.stable) continue;
            if (this.stable === null) throw new Error("Lost binding positions");
            this.stable.pop();
        }
    }

    private hold(this: mut<Replacements>, syntax: Syntax, owner: DeclarationId, writes: Initialization, node: NodeId, root: NodeId,
        reports: mut<Reports>): boolean {
        const site = syntax.span(node);
        if (writes.loans === null && !writes.captured(root)) return true;
        const location = writes.locateLoan(root, site, reports);
        if (location === null) return !reports.stopped();
        const scope = writes.loanScope(location);
        if (scope.loans === null) throw new Error("Missing replacement loans");
        const loan = scope.loans.binding(location.binding);
        const revision = loan.stableRevision();
        if (revision !== null && this.stable !== null) {
            const prior = this.stable.lookup(root.position, revision);
            if (prior !== null) {
                if (!reports.admitWork(chargeFlow, 1, site)) return false;
                appendRow(this.operations, new Observation(owner, node, null, prior));
                return true;
            }
        }
        const selected = loan.filtered(scope, null, site, reports);
        if (reports.stopped() || !reports.admitWork(chargeFlow, 1, site)) return false;
        const sources: borrow<List<Support>> = selected ?? loan.sources;
        let saved = new Backings(revision !== null);
        if (!saved.record(scope, sources, site, reports)) return false;
        if (revision !== null) {
            if (this.stable === null) this.stable = new PairIndex();
            this.stable.insert(root.position, revision, rowCount(this.operations));
        }
        appendRow(this.operations, new Observation(owner, node, move(saved), null));
        return true;
    }

    observe(this: mut<Replacements>, ops: Actions, syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
        writes: Initialization, node: NodeId, action: Action, reports: mut<Reports>): boolean {
        if (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)) {
            return !ops.local.get(action).access.value() || this.hold(syntax, owner, writes, node, ops.local.get(action).local, reports);
        }
        if (action.kind.same(actParameterRead) || action.kind.same(actParameterCopy)) {
            return this.hold(syntax, owner, writes, node, legacyParameter(syntax, bindings.definition(owner), ops.parameter.get(action).parameter), reports);
        }
        if (action.kind.same(actSourceCall) || action.kind.same(actExternalCall) || action.kind.same(actValueCall)
            || action.kind.same(actConstruct) || action.kind.same(actMethodCall)) {
            const signature = selectedSignature(ops, action);
            const access = action.kind.same(actMethodCall) ? ops.methodCall.get(action).target.access : null;
            if (signature === null || (!headers.types().hasNonReadInput(signature)
                && (access === null || access.read()))) return true;
        } else if (!action.kind.same(actReplaceLocal) && !action.kind.same(actConditionalLocalWrite) && !action.kind.same(actReplaceParameter)
            && !action.kind.same(actConditionalParameterWrite) && !action.kind.same(actReplaceField) && !action.kind.same(actOperatorUpdate)) return true;
        if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return false;
        appendRow(this.operations, new Observation(owner, node, null, null));
        return true;
    }

    close(syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
        reports: mut<Reports>): boolean {
        if (rowCount(this.operations) === 0 || reports.hasErrors()) return true;
        let graph = new ReplacementGraph();
        for (let index: uint32 = 0; index < rowCount(this.operations); index += 1) {
            if (!graph.record(syntax, headers, builder, rowAt(this.operations, index), index, reports)) return false;
        }
        return graph.solve(syntax, bindings, headers, builder, this.operations, reports);
    }
}
