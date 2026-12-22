import { legacyFieldType, legacyKind, legacyParameter, formArrow, formConstructor, formUsing } from "../syntax/legacy.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { issueARROW02, issueLOAN02, issueORIGIN02 } from "../diagnostics/codes.js";
import { actBindLocal, actClosure, actFieldRead, actLocalRead, actParameterRead } from "./action-kinds.js";
import type { CapturePlan } from "./environment.js";
import type { Bindings } from "../binding/scopes.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { ResultBinding } from "../types/origins.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { selectedSignature } from "./call-targets.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";
import { type Access, mutAccess, readAccess, storeAccess } from "./operands.js";
import type { Place, Places, SupportPath } from "./places.js";

export class Support implements ImplicitlyCopyable {
    readonly place: Place;
    readonly site: NodeId;
    readonly carried: boolean;
    readonly exclusive: boolean;

    readonly path: SupportPath | null;
    readonly cleanup: boolean;

    constructor(place: Place, site: NodeId, carried: boolean, exclusive: boolean, path: SupportPath | null, cleanup: boolean) {
        this.cleanup = cleanup;
        this.path = path;
        this.place = place;
        this.site = site;
        this.carried = carried;
        this.exclusive = exclusive;
    }
}

function projects(places: Places, origin: SupportPath | null, place: Place | null): boolean {
    if (origin === null) return true;
    for (let current = place; current !== null && current.depth !== 0; current = places.parent(current)) {
        if (current.depth <= origin.fieldCount() && current.field !== null
            && current.field.position !== places.supportField(origin, current.depth - 1).position) return false;
    }
    return true;
}

export function incomingPath(places: mut<Places>, place: Place): SupportPath | null {
    return place.depth === 0 ? null : places.installedPath(place, null);
}

export function projected(source: Support, path: SupportPath | null): Support {
    return new Support(source.place, source.site, source.carried, source.exclusive, path, source.cleanup);
}

function installed(places: mut<Places>, source: Support, into: Place): Support {
    if (into.depth === 0) return source;
    const path = places.installedPath(into, source.path);
    return projected(source, path.fieldCount() === 0 ? null : path);
}

export function matchesPath(places: Places, binding: ResultBinding, slot: uint32, first: uint32, path: SupportPath | null): boolean {
    if (path === null) return true;
    const count = binding.at(slot).fieldCount() - first;
    for (let index: uint32 = 0; index < count && index < path.fieldCount(); index += 1) {
        if (binding.field(slot, first + index).position !== places.supportField(path, index).position) return false;
    }
    return true;
}

function samePath(binding: ResultBinding, left: uint32, right: uint32): boolean {
    const width = binding.at(left).fieldCount();
    if (width !== binding.at(right).fieldCount()) return false;
    for (let index: uint32 = 0; index < width; index += 1) {
        if (binding.field(left, index).position !== binding.field(right, index).position) return false;
    }
    return true;
}

function throughLoan(places: Places, syntax: Syntax, builder: BodyBuilder, headers: Headers, place: Place): boolean {
    for (let part: Place | null = place; part !== null; part = places.parent(part)) {
        if (part.field !== null && !headers.loanAccess(builder.bindings,
            legacyFieldType(syntax, builder.bindings.definition(part.field))).value()) return true;
    }
    return false;
}

class Loan {
    readonly revision: uint32;
    readonly local: NodeId;
    readonly exclusive: boolean;
    sources: List<Support>;
    positions: PairIndex | null;
    cleanup: boolean;
    pending: boolean;

    constructor(local: NodeId, revision: uint32, exclusive: boolean, sources: owned<List<Support>>, cleanup: boolean) {
        this.revision = revision;
        this.positions = null;
        this.cleanup = cleanup;
        this.pending = false;
        this.local = local;
        this.exclusive = exclusive;
        this.sources = move(sources);
    }

    stableRevision(): uint32 | null { return this.positions === null ? this.revision : null; }

    // Null means the reader can use the original list. An empty projection
    // has its own list, even when no stored support overlaps the selection.
    filtered(writes: Initialization, part: Place | null, site: Span, reports: mut<Reports>): List<Support> | null {
        if (this.positions === null && (part === null || part.depth === 0)) return null;
        if (!reports.admitWork(chargeAccess, rowCount(this.sources), site)) return null;
        let active = createList<Support>();
        for (let index: uint32 = 0; index < rowCount(this.sources); index += 1) {
            if (!writes.journal.holds(this.local, index)) continue;
            const source = rowAt(this.sources, index);
            if (part === null || part.depth === 0) appendRow(active, source);
            else {
                const fields: uint32 = source.path === null ? 0 : source.path.fieldCount();
                if (!reports.admitWork(chargeAccess, part.depth + fields, site)) return null;
                if (projects(writes.placeTable(), source.path, part)) {
                    const path = source.path;
                    appendRow(active, path === null ? source : projected(source, path.suffix(part.depth)));
                }
            }
        }
        return move(active);
    }
}

class Child implements ImplicitlyCopyable {
    readonly binding: uint32;
    readonly revision: uint32;
    readonly slot: uint32;

    constructor(binding: uint32, revision: uint32, slot: uint32) {
        this.binding = binding;
        this.revision = revision;
        this.slot = slot;
    }
}

export function exclusiveInvocation(ops: Actions, syntax: Syntax, bindings: Bindings, headers: Headers, writes: Initialization, owner: NodeId,
    action: Action, site: Span, reports: mut<Reports>): boolean {
    if (action.kind.same(actClosure)) {
        const captures: borrow<CapturePlan | null> = ops.closure.get(action).captures;
        return captures !== null && captures.writes;
    }
    if (action.kind.same(actParameterRead)) return headers.parameterAccess(syntax, legacyParameter(syntax, owner, ops.parameter.get(action).parameter)).mutable();
    if (action.kind.same(actLocalRead)) return ops.local.get(action).access.mutable() || writes.writingCallback(syntax, ops.local.get(action).local, site, reports);
    if (action.kind.same(actFieldRead)) return headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(ops.field.get(action).field))).mutable();
    const signature = selectedSignature(ops, action);
    return signature !== null && headers.types().resultBinding(signature).access.mutable();
}

function writer(syntax: Syntax, source: Support): boolean {
    return source.exclusive && legacyKind(syntax, source.place.root).same(formArrow);
}

export function readCallable(syntax: Syntax, sources: List<Support>, site: Span, reports: mut<Reports>): boolean {
    if (!reports.admitWork(chargeAccess, rowCount(sources), site)) return false;
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        const source = rowAt(sources, index);
        if (!writer(syntax, source)) continue;
        reports.report(Finding.plain(issueARROW02, site, syntax.span(source.place.root)));
        return false;
    }
    return true;
}

class Demand implements ImplicitlyCopyable {
    readonly binding: uint32;
    readonly part: Place | null;

    constructor(binding: uint32, part: Place | null) {
        this.binding = binding;
        this.part = part;
    }
}

// Root key 0 selects the local binding, key 1 its dependents as backing.
// No row in either list holds a reference into the other.
function appendChild(roots: mut<PairIndex>, children: mut<List<List<Child>>>, backing: NodeId, child: Child): void {
    const next = rowCount(children);
    const prior = roots.insert(backing.position, 1, next);
    if (prior === null) appendRow(children, createList<Child>());
    appendRow(editRow(children, prior ?? next), child);
}

export class ResultDestination {
    readonly target: Place | null;
    private protectedSources: List<Support> | null;

    private constructor(target: Place | null, protectedSources: owned<List<Support> | null>) {
        this.target = target;
        this.protectedSources = move(protectedSources);
    }

    static installation(target: Place): ResultDestination { return new ResultDestination(target, null); }

    static returning(intercepted: boolean): ResultDestination {
        return new ResultDestination(null, intercepted ? createList<Support>() : null);
    }

    protect(this: mut<ResultDestination>, support: Support): void {
        if (this.protectedSources !== null && !support.carried) appendRow(this.protectedSources, support);
    }

    takeProtection(this: owned<ResultDestination>): List<Support> | null {
        const sources = move(this.protectedSources);
        this.protectedSources = null;
        return move(sources);
    }
}

export class Loans {
    private roots: PairIndex;
    private bindings: List<Loan>;
    private children: List<List<Child>>;

    constructor() {
        this.roots = new PairIndex();
        this.bindings = createList<Loan>();
        this.children = createList<List<Child>>();
    }

    position(root: NodeId): uint32 | null { return this.roots.lookup(root.position, 0); }

    binding(position: owned<uint32>): borrow<Loan> { return rowAt(this.bindings, position); }

    writing(syntax: Syntax, writes: Initialization, position: uint32, site: Span, reports: mut<Reports>): boolean {
        const loan = this.binding(position);
        if (loan.exclusive) return true;
        if (!reports.admitWork(chargeAccess, rowCount(loan.sources), site)) return false;
        for (let index: uint32 = 0; index < rowCount(loan.sources); index += 1) {
            if (writes.journal.holds(loan.local, index) && writer(syntax, rowAt(loan.sources, index))) return true;
        }
        return false;
    }

    pendingReturn(this: mut<Loans>, local: NodeId, active: boolean): void {
        const position = this.roots.lookup(local.position, 0);
        if (position === null) return;
        editRow(this.bindings, position).pending = active;
    }

    carries(local: NodeId): boolean { return this.position(local) !== null; }

    required(local: NodeId, cleanupOnly: boolean): boolean {
        const position = this.position(local);
        return position !== null && (!cleanupOnly || this.binding(position).cleanup);
    }

    static acquire(syntax: Syntax, writes: mut<Initialization>, sources: List<Support>, site: Span, reports: mut<Reports>,
        destination: NodeId | null): boolean {
        if (!reports.admitWork(chargeAccess, rowCount(sources), site)) return false;
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            const source = rowAt(sources, index);
            if (source.carried) continue;
            if (!Loans.touch(syntax, writes, source.place, source.exclusive ? mutAccess : readAccess, site, reports, destination)) return false;
            if (source.exclusive && !writes.invalidate(source.place, true, site, reports, null)) return false;
        }
        return true;
    }

    private remember(this: mut<Loans>, position: uint32, stored: Support, key: uint32): uint32 {
        let loan = editRow(this.bindings, position);
        if (loan.positions === null) throw new Error("Missing installed support index");
        const slot = rowCount(loan.sources);
        const previous = loan.positions.insert(stored.place.id.index(), key, slot);
        if (previous !== null) return previous;
        if (stored.cleanup) loan.cleanup = true;
        if (!stored.carried) appendChild(this.roots, this.children, stored.place.root, new Child(position, loan.revision, slot));
        appendRow(loan.sources, stored);
        return slot;
    }

    static install(writes: mut<Initialization>, target: Place, sources: List<Support>,
        site: Span, reports: mut<Reports>): boolean {
        let graph = writes.ensureLoans();
        const next = rowCount(graph.bindings);
        const priorBinding = graph.roots.insert(target.root.position, 0, next);
        if (priorBinding === null) appendRow(graph.bindings, new Loan(target.root, 0, false, createList<Support>(), false));
        const position = priorBinding ?? next;
        let loan = editRow(graph.bindings, position);
        const first = loan.positions === null;
        if (loan.positions === null) loan.positions = new PairIndex();
        const count = rowCount(loan.sources);
        if (!reports.admitWork(chargeAccess, count + rowCount(sources), site)) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            const prior: Support = rowAt(writes.loanTable().binding(position).sources, index);
            const length: uint32 = prior.path === null ? 0 : prior.path.fieldCount();
            if (!reports.admitWork(chargeAccess, target.depth + length, site)) return false;
            if (first) {
                const key = writes.places().supportKey(prior.path, prior.cleanup, prior.carried, prior.exclusive);
                let current = editRow(writes.ensureLoans().bindings, position);
                if (current.positions === null) throw new Error("Missing installed support index");
                current.positions.insert(prior.place.id.index(), key, index);
            }
            if (target.depth <= length && projects(writes.placeTable(), prior.path, target)) writes.journal.retire(target.root, index);
        }
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            const source = rowAt(sources, index);
            const fields: uint32 = source.path === null ? 0 : source.path.fieldCount();
            if (!reports.admitWork(chargeAccess, target.depth + fields, site)) return false;
            const stored = installed(writes.places(), source, target);
            const key = writes.places().supportKey(stored.path, stored.cleanup, stored.carried, stored.exclusive);
            const slot = writes.ensureLoans().remember(position, stored, key);
            const backing = stored.place.root;
            const borrowed = !stored.carried && backing.position > target.root.position;
            writes.journal.grant(target.root, slot, target.root, borrowed ? backing : null);
        }
        return true;
    }

    static bind(writes: mut<Initialization>, local: NodeId, exclusive: boolean, sources: owned<List<Support>>,
        lifetime: NodeId): void {
        let graph = writes.ensureLoans();
        const next = rowCount(graph.bindings);
        const prior = graph.roots.insert(local.position, 0, next);
        const revision: uint32 = prior === null ? 0 : graph.binding(prior).revision + 1;
        let cleanup = false;
        for (let slot: uint32 = 0; slot < rowCount(sources); slot += 1) {
            const source = rowAt(sources, slot);
            if (source.cleanup) cleanup = true;
            if (!source.carried) {
                let current = writes.ensureLoans();
                appendChild(current.roots, current.children, source.place.root, new Child(prior ?? next, revision, slot));
            }
            writes.journal.grant(local, slot, lifetime, null);
        }
        const loan = new Loan(local, revision, exclusive, move(sources), cleanup);
        if (prior === null) appendRow(writes.ensureLoans().bindings, move(loan));
        else replaceRow(writes.ensureLoans().bindings, prior, move(loan));
    }

    require(syntax: Syntax, writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>, part: Place | null,
        cleanupOnly: boolean): boolean {
        return this.check(syntax, writes, root, site, reports, part, cleanupOnly, null);
    }

    invalidOnExit(writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>, cleanupOnly: boolean): NodeId | null {
        return this.invalid(writes, root, null, site, reports, cleanupOnly, null);
    }

    private check(syntax: Syntax, writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>, part: Place | null,
        cleanupOnly: boolean, destination: NodeId | null): boolean {
        const invalid = this.invalid(writes, root, part, site, reports, cleanupOnly, destination);
        if (invalid === null) return !reports.stopped();
        const self = destination !== null && destination.position === invalid.position;
        reports.report(Finding.plain(self ? issueORIGIN02 : issueLOAN02, site, syntax.span(invalid)));
        return false;
    }

    private invalid(writes: Initialization, root: NodeId, part: Place | null, site: Span, reports: mut<Reports>,
        cleanupOnly: boolean, destination: NodeId | null): NodeId | null {
        if (destination !== null && root.position === destination.position) return root;
        const position = this.roots.lookup(root.position, 0);
        if (position === null || (cleanupOnly && !rowAt(this.bindings, position).cleanup)) return null;
        let pending = createList<Demand>();
        let seen = new PairIndex();
        appendRow(pending, new Demand(position, part));
        while (rowCount(pending) !== 0) {
            const demand = popRow(pending);
            const next = rowAt(this.bindings, demand.binding);
            if (seen.insert(next.local.position, demand.part === null ? 0 : demand.part.id.index() + 1, 0) !== null) continue;
            if (!reports.admitWork(chargeAccess, rowCount(next.sources), site)) return null;
            for (let index: uint32 = 0; index < rowCount(next.sources); index += 1) {
                const source = rowAt(next.sources, index);
                if (cleanupOnly && next.local.position === root.position && !source.cleanup) continue;
                if (demand.part !== null && source.path !== null && !reports.admitWork(chargeAccess, demand.part.depth, site)) return null;
                if (!writes.journal.holds(next.local, index) || !projects(writes.placeTable(), source.path, demand.part)) continue;
                if (!writes.journal.granted(next.local, index)) return next.local;
                if (source.carried) continue;
                if (destination !== null && source.place.root.position === destination.position) return source.place.root;
                const parent = this.roots.lookup(source.place.root.position, 0);
                if (parent !== null) appendRow(pending, new Demand(parent, source.place));
            }
        }
        return null;
    }

    static touch(syntax: Syntax, writes: mut<Initialization>, place: Place, access: Access, site: Span, reports: mut<Reports>,
        destination: NodeId | null): boolean {
        // A store displaces children here. The write checks whether the
        // location or its cleanup actually needs the previous backing.
        const graph = writes.loanTable();
        if (!access.same(storeAccess) && !graph.check(syntax, writes, place.root, site, reports, place, false, destination)) return false;
        const position = graph.roots.lookup(place.root.position, 1);
        if (position === null) return true;
        const count = rowCount(rowAt(graph.children, position));
        if (!reports.admitWork(chargeAccess, count, site)) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            const current = writes.loanTable();
            const child: Child = rowAt(rowAt(current.children, position), index);
            const loan = current.binding(child.binding);
            if (loan.revision !== child.revision) continue;
            const source = rowAt(loan.sources, child.slot);
            if (!access.exclusive() && !source.exclusive) continue;
            if (!writes.journal.granted(loan.local, child.slot)) continue;
            if (!reports.admitWork(chargeAccess, place.depth + source.place.depth, site)) return false;
            if (!writes.placeTable().overlaps(place, source.place)) continue;
            if (loan.pending || legacyKind(syntax, loan.local).same(formUsing) || legacyKind(syntax, loan.local).same(formConstructor)) {
                reports.report(Finding.plain(issueLOAN02, site, syntax.span(loan.local)));
                return false;
            }
            const local = loan.local;
            writes.journal.expire(local, child.slot);
        }
        return true;
    }

    static within(syntax: Syntax, builder: BodyBuilder, headers: Headers, writes: mut<Initialization>, owner: NodeId, contract: ResultBinding,
        sources: List<Support>, site: Span, reports: mut<Reports>, destination: mut<ResultDestination>): boolean {
        if (!reports.admitWork(chargeAccess, rowCount(sources), site)) return false;
        const target = destination.target;
        let pending = createList<Support>();
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            const source = rowAt(sources, index);
            if (writer(syntax, source)) continue;
            let seen = new PairIndex();
            const depth: uint32 = target === null ? 0 : target.depth;
            const fields: uint32 = source.path === null ? 0 : source.path.fieldCount();
            if (!reports.admitWork(chargeAccess, depth + fields, site)) return false;
            const resultPath = target === null ? source.path : installed(writes.places(), source, target).path;
            appendRow(pending, source);
            while (rowCount(pending) !== 0) {
                const current = popRow(pending);
                const root = current.place.root;
                if (seen.insert(current.place.id.index(), current.carried ? 1 : 0, 0) !== null) continue;
                if (!reports.admitWork(chargeAccess, contract.count() + current.place.depth, site)) return false;
                // A parent can be scoped to the try body. Its backing
                // must remain protected even after that local disappears.
                destination.protect(current);
                const incoming = current.carried ? incomingPath(writes.places(), current.place) : null;
                let previous: uint32 | null = null;
                let permitted = false;
                for (let position: uint32 = 0; position < contract.count(); position += 1) {
                    const expected = contract.at(position);
                    if (!reports.admitWork(chargeAccess, expected.fieldCount() * 2, site)) return false;
                    if (!matchesPath(writes.placeTable(), contract, position, 0, resultPath)) continue;
                    if (previous !== null && !samePath(contract, previous, position)) {
                        if (!permitted) break;
                        permitted = false;
                    }
                    previous = position;
                    const parameter = expected.parameter;
                    const input = parameter === null ? owner : legacyParameter(syntax, owner, parameter);
                    if (input.position !== root.position) continue;
                    const depth = expected.inputDepth;
                    if (!expected.carried || (current.carried && (depth === null
                        || matchesPath(writes.placeTable(), contract, position, expected.fieldCount() - depth, incoming)))) permitted = true;
                }
                if (permitted) continue;
                const graph = writes.loanTable();
                const binding = graph.position(root);
                const local = builder.action(root);
                const alias = local !== null && local.kind.same(actBindLocal) && !builder.output.ops.local.get(local).access.value();
                if (current.carried || binding === null || legacyKind(syntax, root).same(formUsing)
                    || (!alias && !throughLoan(writes.placeTable(), syntax, builder, headers, current.place))) {
                    reports.report(Finding.plain(issueORIGIN02, site, syntax.span(root)));
                    return false;
                }
                const loan = graph.binding(binding);
                if (!reports.admitWork(chargeAccess, rowCount(loan.sources), site)) return false;
                for (let slot: uint32 = 0; slot < rowCount(loan.sources); slot += 1) {
                    if (!writes.journal.holds(root, slot)) continue;
                    const parent = rowAt(loan.sources, slot);
                    if (!reports.admitWork(chargeAccess, current.place.depth, site)) return false;
                    if (projects(writes.placeTable(), parent.path, current.place)) appendRow(pending, parent);
                }
            }
        }
        return true;
    }
}
