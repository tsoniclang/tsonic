import { chargeAccess } from "../model/charges.js";
import { issueARROW02, issueLOAN01, issueLOAN02, issueORIGIN02 } from "../model/codes.js";
import { kindAbsence, kindApplication, kindCallable, kindInterface, kindNever, kindUnion, kindVariable } from "../model/type-kinds.js";
import { implicitCopy } from "../model/core.js";
import { actBindLocal, actClosure, actCoalesce, actConditional, actConstantRead, actConstruct, actExplicitCopy,
    actExplicitMove, actExternalValue, actFieldCopy, actFieldRead, actFixedArrayElements, actFixedArrayZero,
    actFunctionValue, actIndexCopy, actIndexRead, actLocalCopy, actLocalRead, actMethodCall, actMoveClosure,
    actOperatorUpdate, actParameterCopy, actParameterRead, actPayloadCopy, actPayloadRead, actReceiverCopy, actReturn } from "./action-kinds.js";
import type { CapturePlan } from "./environment.js";
import { formArrow, formArrowParameter, formConstructor, formLet, formMethod, formParameter, formUsing } from "../syntax/forms.js";
import { NodeList } from "../model/id-lists.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { supportsCopy } from "../types/relations.js";
import type { Types } from "../types/formation.js";
import { readMode, valueMode, type ResultMode, type ResultBinding, type ResultBindingId } from "../types/origins.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { writable } from "./members.js";
import { selectedSignature, type Action, type Actions } from "./operations.js";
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
            && current.field.index() !== places.supportField(origin, current.depth - 1).index()) return false;
    }
    return true;
}

export function incomingPath(places: mut<Places>, place: Place): SupportPath | null {
    return place.depth === 0 ? null : places.installedPath(place, null);
}

function projected(source: Support, path: SupportPath | null): Support {
    return new Support(source.place, source.site, source.carried, source.exclusive, path, source.cleanup);
}

function installed(places: mut<Places>, source: Support, into: Place): Support {
    if (into.depth === 0) return source;
    const path = places.installedPath(into, source.path);
    return projected(source, path.fieldCount() === 0 ? null : path);
}

function matchesPath(places: Places, binding: ResultBinding, slot: uint32, first: uint32, path: SupportPath | null): boolean {
    if (path === null) return true;
    const count = binding.at(slot).fieldCount() - first;
    for (let index: uint32 = 0; index < count && index < path.fieldCount(); index += 1) {
        if (binding.field(slot, first + index).index() !== places.supportField(path, index).index()) return false;
    }
    return true;
}

function samePath(binding: ResultBinding, left: uint32, right: uint32): boolean {
    const width = binding.at(left).fieldCount();
    if (width !== binding.at(right).fieldCount()) return false;
    for (let index: uint32 = 0; index < width; index += 1) {
        if (binding.field(left, index).index() !== binding.field(right, index).index()) return false;
    }
    return true;
}

function throughLoan(places: Places, syntax: Syntax, builder: BodyBuilder, headers: Headers, place: Place): boolean {
    for (let part: Place | null = place; part !== null; part = places.parent(part)) {
        if (part.field !== null && !headers.loanAccess(builder.bindings,
            syntax.fieldType(builder.bindings.definition(part.field))).value()) return true;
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
            if (!writes.holds(this.local, index)) continue;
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
    if (action.kind.same(actParameterRead)) return headers.parameterAccess(syntax, syntax.parameter(owner, ops.parameter.get(action).parameter)).mutable();
    if (action.kind.same(actLocalRead)) return ops.local.get(action).access.mutable() || writes.writingCallback(syntax, ops.local.get(action).local, site, reports);
    if (action.kind.same(actFieldRead)) return headers.loanAccess(bindings, syntax.fieldType(bindings.definition(ops.field.get(action).field))).mutable();
    const signature = selectedSignature(ops, action);
    return signature !== null && headers.types().resultBinding(signature).access.mutable();
}

function writer(syntax: Syntax, source: Support): boolean {
    return source.exclusive && syntax.kind(source.place.root).same(formArrow);
}

export function readCallable(syntax: Syntax, sources: List<Support>, site: Span, reports: mut<Reports>): boolean {
    if (!reports.admitWork(chargeAccess, rowCount(sources), site)) return false;
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        const source = rowAt(sources, index);
        if (!writer(syntax, source)) continue;
        reports.report(Finding.access(issueARROW02, site, syntax.span(source.place.root)));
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
    const prior = roots.insert(backing.index(), 1, next);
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

    position(root: NodeId): uint32 | null { return this.roots.lookup(root.index(), 0); }

    binding(position: owned<uint32>): borrow<Loan> { return rowAt(this.bindings, position); }

    writing(syntax: Syntax, writes: Initialization, position: uint32, site: Span, reports: mut<Reports>): boolean {
        const loan = this.binding(position);
        if (loan.exclusive) return true;
        if (!reports.admitWork(chargeAccess, rowCount(loan.sources), site)) return false;
        for (let index: uint32 = 0; index < rowCount(loan.sources); index += 1) {
            if (writes.holds(loan.local, index) && writer(syntax, rowAt(loan.sources, index))) return true;
        }
        return false;
    }

    pendingReturn(this: mut<Loans>, local: NodeId, active: boolean): void {
        const position = this.roots.lookup(local.index(), 0);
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
        const priorBinding = graph.roots.insert(target.root.index(), 0, next);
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
            if (target.depth <= length && projects(writes.placeTable(), prior.path, target)) writes.retire(target.root, index);
        }
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            const source = rowAt(sources, index);
            const fields: uint32 = source.path === null ? 0 : source.path.fieldCount();
            if (!reports.admitWork(chargeAccess, target.depth + fields, site)) return false;
            const stored = installed(writes.places(), source, target);
            const key = writes.places().supportKey(stored.path, stored.cleanup, stored.carried, stored.exclusive);
            const slot = writes.ensureLoans().remember(position, stored, key);
            const backing = stored.place.root;
            const borrowed = !stored.carried && backing.index() > target.root.index();
            writes.grant(target.root, slot, target.root, borrowed ? backing : null);
        }
        return true;
    }

    static bind(writes: mut<Initialization>, local: NodeId, exclusive: boolean, sources: owned<List<Support>>,
        lifetime: NodeId): void {
        let graph = writes.ensureLoans();
        const next = rowCount(graph.bindings);
        const prior = graph.roots.insert(local.index(), 0, next);
        const revision: uint32 = prior === null ? 0 : graph.binding(prior).revision + 1;
        let cleanup = false;
        for (let slot: uint32 = 0; slot < rowCount(sources); slot += 1) {
            const source = rowAt(sources, slot);
            if (source.cleanup) cleanup = true;
            if (!source.carried) {
                let current = writes.ensureLoans();
                appendChild(current.roots, current.children, source.place.root, new Child(prior ?? next, revision, slot));
            }
            writes.grant(local, slot, lifetime, null);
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
        const self = destination !== null && destination.index() === invalid.index();
        reports.report(Finding.access(self ? issueORIGIN02 : issueLOAN02, site, syntax.span(invalid)));
        return false;
    }

    private invalid(writes: Initialization, root: NodeId, part: Place | null, site: Span, reports: mut<Reports>,
        cleanupOnly: boolean, destination: NodeId | null): NodeId | null {
        if (destination !== null && root.index() === destination.index()) return root;
        const position = this.roots.lookup(root.index(), 0);
        if (position === null || (cleanupOnly && !rowAt(this.bindings, position).cleanup)) return null;
        let pending = createList<Demand>();
        let seen = new PairIndex();
        appendRow(pending, new Demand(position, part));
        while (rowCount(pending) !== 0) {
            const demand = popRow(pending);
            const next = rowAt(this.bindings, demand.binding);
            if (seen.insert(next.local.index(), demand.part === null ? 0 : demand.part.id.index() + 1, 0) !== null) continue;
            if (!reports.admitWork(chargeAccess, rowCount(next.sources), site)) return null;
            for (let index: uint32 = 0; index < rowCount(next.sources); index += 1) {
                const source = rowAt(next.sources, index);
                if (cleanupOnly && next.local.index() === root.index() && !source.cleanup) continue;
                if (demand.part !== null && source.path !== null && !reports.admitWork(chargeAccess, demand.part.depth, site)) return null;
                if (!writes.holds(next.local, index) || !projects(writes.placeTable(), source.path, demand.part)) continue;
                if (!writes.granted(next.local, index)) return next.local;
                if (source.carried) continue;
                if (destination !== null && source.place.root.index() === destination.index()) return source.place.root;
                const parent = this.roots.lookup(source.place.root.index(), 0);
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
        const position = graph.roots.lookup(place.root.index(), 1);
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
            if (!writes.granted(loan.local, child.slot)) continue;
            if (!reports.admitWork(chargeAccess, place.depth + source.place.depth, site)) return false;
            if (!writes.placeTable().overlaps(place, source.place)) continue;
            if (loan.pending || syntax.kind(loan.local).same(formUsing) || syntax.kind(loan.local).same(formConstructor)) {
                reports.report(Finding.access(issueLOAN02, site, syntax.span(loan.local)));
                return false;
            }
            const local = loan.local;
            writes.expire(local, child.slot);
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
                    const input = parameter === null ? owner : syntax.parameter(owner, parameter);
                    if (input.index() !== root.index()) continue;
                    const depth = expected.inputDepth;
                    if (!expected.carried || (current.carried && (depth === null
                        || matchesPath(writes.placeTable(), contract, position, expected.fieldCount() - depth, incoming)))) permitted = true;
                }
                if (permitted) continue;
                const graph = writes.loanTable();
                const binding = graph.position(root);
                const local = builder.action(root);
                const alias = local !== null && local.kind.same(actBindLocal) && !builder.output.ops.local.get(local).access.value();
                if (current.carried || binding === null || syntax.kind(root).same(formUsing)
                    || (!alias && !throughLoan(writes.placeTable(), syntax, builder, headers, current.place))) {
                    reports.report(Finding.access(issueORIGIN02, site, syntax.span(root)));
                    return false;
                }
                const loan = graph.binding(binding);
                if (!reports.admitWork(chargeAccess, rowCount(loan.sources), site)) return false;
                for (let slot: uint32 = 0; slot < rowCount(loan.sources); slot += 1) {
                    if (!writes.holds(root, slot)) continue;
                    const parent = rowAt(loan.sources, slot);
                    if (!reports.admitWork(chargeAccess, current.place.depth, site)) return false;
                    if (projects(writes.placeTable(), parent.path, current.place)) appendRow(pending, parent);
                }
            }
        }
        return true;
    }
}

function selects(outer: ResultBinding, selected: uint32, inner: ResultBinding, slot: uint32): boolean {
    const target = outer.at(selected);
    const path = inner.at(slot);
    const depth = target.inputDepth;
    if (depth === null) return true;
    const start = target.fieldCount() - depth;
    for (let index: uint32 = 0; index < depth && index < path.fieldCount(); index += 1) {
        if (outer.field(selected, start + index).index() !== inner.field(slot, index).index()) return false;
    }
    return true;
}

class TransferId implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
}

class Transfer implements ImplicitlyCopyable {
    private readonly binding: ResultBindingId | null;
    readonly slot: uint32;
    readonly outer: TransferId | null;

    constructor(binding: ResultBindingId | null, slot: uint32, outer: TransferId | null) {
        this.binding = binding;
        this.slot = slot;
        this.outer = outer;
    }

    grouped(): boolean { return this.binding === null; }

    contract(): ResultBindingId {
        if (this.binding === null) throw new Error("Grouped payload has no declared origin");
        return this.binding;
    }
}

class Requirement implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly exclusive: boolean;
    readonly required: TypeId | null;
    readonly transfer: TransferId | null;

    constructor(node: NodeId, exclusive: boolean, required: TypeId | null, transfer: TransferId | null) {
        this.transfer = transfer;
        this.node = node;
        this.exclusive = exclusive;
        this.required = required;
    }
}

export class Requirements {
    private pending: List<Requirement>;
    private transfers: List<Transfer> | null;
    readonly exclusive: boolean;
    readonly environment: boolean;
    readonly immediate: boolean;
    readonly guard: boolean;
    readonly replacement: NodeId | null;

    private constructor(access: ResultMode, immediate: boolean, guard: boolean, replacement: NodeId | null) {
        this.pending = createList<Requirement>();
        this.transfers = null;
        this.exclusive = access.mutable();
        this.environment = access.value();
        this.immediate = immediate;
        this.guard = guard;
        this.replacement = replacement;
    }

    static storage(access: ResultMode): Requirements { return new Requirements(access, false, false, null); }
    static operand(access: ResultMode): Requirements { return new Requirements(access, true, false, null); }
    static lock(): Requirements { return new Requirements(readMode, false, true, null); }
    static replace(root: NodeId): Requirements { return new Requirements(valueMode, false, false, root); }

    private push(this: mut<Requirements>, step: Transfer): TransferId {
        if (this.transfers === null) this.transfers = createList<Transfer>();
        const id = new TransferId(rowCount(this.transfers));
        appendRow(this.transfers, step);
        return id;
    }

    group(this: mut<Requirements>, outer: TransferId | null): TransferId {
        return this.push(new Transfer(null, 0, outer));
    }

    private at(id: TransferId): Transfer {
        if (this.transfers === null) throw new Error("Missing result path");
        return rowAt(this.transfers, id.position);
    }

    add(this: mut<Requirements>, demand: Requirement): void { appendRow(this.pending, demand); }

    next(this: mut<Requirements>): Requirement | null {
        if (rowCount(this.pending) === 0) return null;
        const demand = popRow(this.pending);
        // Siblings share a prefix or refer to earlier positions. An inner map
        // cannot be reachable from a demand below its enclosing expression.
        const count: uint32 = demand.transfer === null ? 0 : demand.transfer.position + 1;
        if (this.transfers !== null) {
            while (rowCount(this.transfers) > count) popRow(this.transfers);
        }
        return demand;
    }

    derive(this: mut<Requirements>, ops: Actions, syntax: Syntax, types: Types, action: Action, node: NodeId, signature: TypeId, outer: TransferId | null,
        reports: mut<Reports>): boolean {
        const binding = types.resultBindingId(signature);
        const contract = types.binding(binding);
        const filter = outer === null ? null : this.at(outer);
        if (!reports.admitWork(chargeAccess, contract.count(), syntax.span(node))) return false;
        for (let next = contract.count(); next > 0; next -= 1) {
            const origin = contract.at(next - 1);
            const parameter = origin.parameter;
            // Narrow a known map before walking its inputs. Chains forwarding
            // the same pair must not multiply the two choices at every call.
            if (filter !== null && !filter.grouped()) {
                if (!reports.admitWork(chargeAccess, origin.fieldCount(), syntax.span(node))) return false;
                if (!selects(types.binding(filter.contract()), filter.slot, contract, next - 1)) continue;
            }
            const transfer = this.push(new Transfer(binding, next - 1, outer));
            const exclusive = origin.access.mutable() && !origin.carried;
            if (parameter !== null) {
                const carrier = origin.carried ? types.parameterType(signature, parameter) : null;
                appendRow(this.pending, new Requirement(syntax.argument(node, parameter), exclusive, carrier, transfer));
            } else if (action.kind.same(actMethodCall)) {
                appendRow(this.pending, new Requirement(ops.methodCall.get(action).target.base, exclusive, origin.carried ? action.type : null, transfer));
            } else throw new Error("Missing origin receiver");
        }
        return true;
    }

    forwardBinding(this: mut<Requirements>, types: Types, writes: mut<Initialization>, sources: mut<List<Support>>,
        binding: uint32, part: Place | null, outer: TransferId | null, site: Span, reports: mut<Reports>): boolean {
        const loan = writes.loanTable().binding(binding);
        const selected = loan.filtered(writes, part, site, reports);
        if (reports.stopped()) return false;
        const count = selected === null ? rowCount(loan.sources) : rowCount(selected);
        if (!reports.admitWork(chargeAccess, count, site)) return false;
        // The closure environment is one group. A place retains its projection.
        const transfer = part === null ? this.group(outer) : outer;
        for (let index: uint32 = 0; index < count; index += 1) {
            const source: Support = selected === null ? rowAt(writes.loanTable().binding(binding).sources, index) : rowAt(selected, index);
            if (!this.forward(types, writes.places(), sources, source, transfer, site, reports)) return false;
        }
        return true;
    }

    forward(types: Types, places: mut<Places>, sources: mut<List<Support>>, source: Support,
        transfer: TransferId | null, site: Span, reports: mut<Reports>): boolean {
        if (transfer === null) {
            appendRow(sources, source);
            return true;
        }
        let path = source.path;
        let cursor: TransferId | null = transfer;
        while (cursor !== null) {
            const step = this.at(cursor);
            cursor = step.outer;
            const length: uint32 = path === null ? 0 : path.fieldCount();
            if (step.grouped()) {
                if (!reports.admitWork(chargeAccess, 1 + length, site)) return false;
                path = null;
                continue;
            }
            const binding = types.binding(step.contract());
            const target = binding.at(step.slot);
            if (!reports.admitWork(chargeAccess, 1 + length + target.fieldCount(), site)) return false;
            const depth = target.inputDepth;
            if (depth !== null && !matchesPath(places, binding, step.slot, target.fieldCount() - depth, path)) return true;
            if (!target.shape.subtree() || depth === null || path === null || length <= depth) {
                path = places.mappedPath(binding, step.slot, null);
            } else if (target.fieldCount() !== 0) {
                path = places.mappedPath(binding, step.slot, path);
            }
        }
        appendRow(sources, path === null && source.path === null ? source : projected(source, path));
        return true;
    }
}

function refuse(syntax: Syntax, node: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.access(issueLOAN01, syntax.span(node), null));
    return null;
}

// Reborrowing keeps the alias as a parent. Only a value copy can
// follow the storage it names to obtain the loans in that storage.
function contents(syntax: Syntax, builder: BodyBuilder, writes: mut<Initialization>, owner: NodeId,
    source: Place, target: NodeId | null, site: Span, reports: mut<Reports>): Place | null {
    let place = source;
    let suffix: List<Place> | null = null;
    while ((target === null || place.root.index() !== target.index()) && !writes.captured(place.root)) {
        const binding = builder.action(place.root);
        if (binding === null || !binding.kind.same(actBindLocal) || builder.output.ops.local.get(binding).access.value()) break;
        if (!reports.admitWork(chargeAccess, 1 + place.depth, site)) return null;
        const value = syntax.child(place.root, syntax.childCount(place.root) - 1);
        const initial = builder.action(builder.delivered(syntax, value));
        const direct = writes.locate(builder.output.ops, syntax, owner, initial);
        if (direct === null || direct.grant !== null) break;
        while (place.parent !== null) {
            if (suffix === null) suffix = createList<Place>();
            appendRow(suffix, place);
            place = writes.placeTable().at(place.parent);
        }
        place = direct;
    }
    if (suffix !== null) {
        let places = writes.places();
        while (rowCount(suffix) !== 0) place = places.append(place, popRow(suffix));
    }
    return place;
}

export function dependencies(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, source: NodeId, type: TypeId, reports: mut<Reports>,
    pending: owned<Requirements>): List<Support> | null {
    const definition = bindings.definition(owner);
    const replacement = pending.replacement;
    let sources = createList<Support>();
    const common = pending.environment && (headers.types().kind(type).same(kindUnion) || headers.types().kind(type).same(kindInterface));
    const initial = common ? pending.group(null) : null;
    const exclusive = pending.exclusive;
    pending.add(new Requirement(source, exclusive, type, initial));
    while (true) {
        const demand = pending.next();
        if (demand === null) break;
        const node = builder.delivered(syntax, demand.node);
        const site = syntax.span(node);
        if (!reports.admitWork(chargeAccess, 1, site)) return null;
        const action = builder.action(node);
        if (action === null) return null;
        const delivered = action.kind.same(actOperatorUpdate) ? headers.types().resultType(builder.output.ops.slot.get(action).signature) : action.type;
        if (headers.types().kind(delivered).same(kindNever)) continue;
        if (action.kind.same(actConditional) || action.kind.same(actCoalesce)) {
            const count = syntax.childCount(node);
            if (builder.output.ops.outcomeOf(action).second) {
                pending.add(new Requirement(syntax.child(node, count - 1), demand.exclusive, demand.required, demand.transfer));
            }
            if (builder.output.ops.outcomeOf(action).first) {
                pending.add(new Requirement(syntax.child(node, count - 2), demand.exclusive, demand.required, demand.transfer));
            }
            continue;
        }
        const carrying = (pending.environment || demand.transfer !== null) && demand.required !== null;
        if (carrying) {
            const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, delivered, node, reports);
            if (profile === null || reports.stopped()) return null;
            if (!profile.canCarry()) continue;
            if (action.kind.same(actMoveClosure) || action.kind.same(actExplicitMove) || action.kind.same(actExplicitCopy)) {
                pending.add(new Requirement(syntax.argument(node, 0), demand.exclusive, demand.required, demand.transfer));
                continue;
            }
            if (action.kind.same(actClosure)) {
                const binding = writes.loans === null ? null : writes.loans.position(node);
                if (binding !== null && !pending.forwardBinding(headers.types(), writes, sources, binding, null,
                    demand.transfer, site, reports)) return null;
                // A writer needs exclusive invocation even when it owns
                // every capture and therefore borrows no storage.
                const captures: borrow<CapturePlan | null> = builder.output.ops.closure.get(action).captures;
                if (captures !== null && captures.writes) {
                    const root = writes.places().root(node, action.type);
                    const writer = new Support(root, node, true, true, null, false);
                    if (!pending.forward(headers.types(), writes.places(), sources, writer, demand.transfer, site, reports)) return null;
                }
                continue;
            }
            if (action.kind.same(actFunctionValue) || action.kind.same(actExternalValue) || action.kind.same(actConstantRead)
                || action.kind.same(actFixedArrayZero) || (action.kind.same(actConstruct) && builder.output.ops.construction.get(action).initializer === null)) continue;
            if (action.kind.same(actFixedArrayElements)) {
                const count = syntax.argumentCount(node);
                if (!reports.admitWork(chargeAccess, count, site)) return null;
                const elements = pending.group(demand.transfer);
                for (let slot = count; slot > 0; slot -= 1) {
                    pending.add(new Requirement(syntax.argument(node, slot - 1), demand.exclusive, demand.required, elements));
                }
                continue;
            }
        }
        let place = writes.locate(builder.output.ops, syntax, definition, action);
        if (!carrying && !demand.exclusive && headers.types().kind(action.type).same(kindCallable)) {
            const exclusiveCall = exclusiveInvocation(builder.output.ops, syntax, bindings, headers, writes, definition, action, site, reports);
            if (reports.stopped()) return null;
            if (exclusiveCall) {
                reports.report(Finding.access(issueARROW02, site, syntax.span(place === null ? node : place.root)));
                return null;
            }
        }
        if (demand.exclusive) {
            if (!writable(syntax, bindings, headers, owner, builder, node)) return refuse(syntax, node, reports);
            if (demand.required !== null && demand.required.index() !== (place === null ? action.type : place.storage).index()) {
                const kind = headers.types().kind(action.type);
                if (place === null || action.type.index() !== demand.required.index() || kind.same(kindAbsence) || kind.same(kindUnion)
                    || kind.same(kindVariable) || kind.same(kindApplication)) return refuse(syntax, node, reports);
                builder.takePayload(demand.node);
            }
        }
        if (place !== null) {
            // A returned address is relative to the selected grant. Its
            // possible owners come from the call, never the call node itself.
            if (place.grant !== null) {
                pending.add(new Requirement(place.root, headers.types().binding(place.grant).access.mutable(), null, demand.transfer));
                continue;
            }
            if (carrying) {
                place = contents(syntax, builder, writes, definition, place, replacement, site, reports);
                if (place === null) return null;
                if (replacement !== null && place.root.index() === replacement.index()) {
                    if (!pending.forward(headers.types(), writes.places(), sources, new Support(place, node, true, false, null, false), demand.transfer, site, reports)) return null;
                    continue;
                }
                const binding = writes.loans === null ? null : writes.loans.position(place.root);
                if (binding !== null) {
                    if (!pending.forwardBinding(headers.types(), writes, sources, binding, place, demand.transfer, site, reports)) return null;
                    continue;
                }
                const kind = syntax.kind(place.root);
                if (!writes.captured(place.root) && !kind.same(formParameter) && !kind.same(formArrowParameter)
                    && !kind.same(formMethod) && !kind.same(formUsing)) continue;
            } else if (action.kind.same(actLocalCopy) || action.kind.same(actParameterCopy) || action.kind.same(actFieldCopy)
                || action.kind.same(actIndexCopy) || action.kind.same(actPayloadCopy) || action.kind.same(actReceiverCopy)) return refuse(syntax, node, reports);
            if (!pending.forward(headers.types(), writes.places(), sources, new Support(place, node, carrying, demand.exclusive, null, false), demand.transfer, site, reports)) return null;
            continue;
        }
        if (action.kind.same(actFieldRead) || action.kind.same(actIndexRead) || action.kind.same(actPayloadRead)) {
            pending.add(new Requirement(syntax.child(node, 0), demand.exclusive, null, demand.transfer));
            continue;
        }
        const signature = selectedSignature(builder.output.ops, action);
        // Keep the actual temporary as a local origin through the call.
        // Even a temporary with no inner loans cannot support an escape.
        if (pending.immediate && !carrying && !demand.exclusive && (signature === null || headers.types().resultBinding(signature).access.value())) {
            const temporary = new Support(writes.places().root(node, delivered), node, false, false, null, false);
            if (!pending.forward(headers.types(), writes.places(), sources, temporary, demand.transfer, site, reports)) return null;
            const transfer = demand.transfer ?? pending.group(null);
            pending.add(new Requirement(node, false, delivered, transfer));
            continue;
        }
        if (pending.guard && !demand.exclusive && (action.kind.same(actExplicitMove)
            || (signature !== null && headers.types().resultBinding(signature).access.value()))) continue;
        if (signature === null) return refuse(syntax, node, reports);
        const contract = headers.types().resultBinding(signature);
        if ((contract.access.value() && !carrying) || (demand.exclusive && !contract.access.mutable())) return refuse(syntax, node, reports);
        if (!pending.derive(builder.output.ops, syntax, headers.types(), action, node, signature, demand.transfer, reports)) return null;
    }
    return move(sources);
}

export function carriedOrigins(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, source: NodeId, reports: mut<Reports>): NodeList | null {
    const type = builder.actionType(builder.delivered(syntax, source));
    if (type === null) return null;
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, source, type, reports, Requirements.operand(valueMode));
    if (sources === null || !readCallable(syntax, sources, syntax.span(source), reports)) return null;
    let roots = new NodeList();
    if (rowCount(sources) === 0) return move(roots);
    let seen = new PairIndex();
    if (!reports.admitWork(chargeAccess, rowCount(sources), syntax.span(source))) return null;
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        const current = rowAt(sources, index);
        const root = current.place.root;
        if (seen.insert(root.index(), current.carried ? 1 : 0, 0) !== null) continue;
        // Delivery has already resolved every carried input. Following
        // the slot again would read a later installation in that slot.
        roots.append(current.carried ? root : current.site);
    }
    return move(roots);
}

export function resultNeedsCopy(ops: Actions, syntax: Syntax, headers: Headers, node: NodeId, action: Action,
    reports: mut<Reports>): boolean | null {
    const signature = selectedSignature(ops, action);
    if (signature === null) return false;
    const types = headers.types();
    const access = types.resultBinding(signature).access;
    if (access.value()) return false;
    if (access.read() && supportsCopy(types, types.resultType(signature), implicitCopy, reports, syntax.span(node))) return true;
    if (!reports.stopped()) reports.report(Finding.access(issueLOAN01, syntax.span(node), null));
    return null;
}

export function bindLoan(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, node: NodeId, contract: ResultBindingId | null,
    destination: TypeId | null, scope: NodeId, intercepted: boolean, reports: mut<Reports>): boolean {
    const action = builder.decision(node);
    const returning = action.kind.same(actReturn);
    if (returning && syntax.childCount(node) === 0) return true;
    const local = action.kind.same(actBindLocal);
    let access: ResultMode;
    let storage: TypeId | null;
    if (action.kind.same(actBindLocal)) {
        access = builder.output.ops.local.get(action).access;
        storage = builder.output.ops.local.get(action).storage;
    } else {
        if (contract === null) throw new Error("Missing result contract");
        access = headers.types().binding(contract).access;
        storage = destination;
    }
    const operand = returning || local ? syntax.child(node, syntax.childCount(node) - 1) : node;
    if (reports.stopped()) return false;
    const environment = access.value();
    if (environment) {
        const type = builder.actionType(syntax.ungroup(operand));
        if (type === null) return true;
        const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, type, operand, reports);
        if (profile === null) return false;
        if (!profile.canCarry()) return true;
    }
    if (storage === null) throw new Error("Missing loan destination");
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, operand, storage, reports, Requirements.storage(access));
    if (sources === null) return false;
    if (environment && rowCount(sources) === 0) return true;
    writes.ensureLoans();
    let protection: List<Support> | null = null;
    if (contract !== null) {
        let result = ResultDestination.returning(intercepted && returning);
        if (!Loans.within(syntax, builder, headers, writes, scope, headers.types().binding(contract),
            sources, syntax.span(operand), reports, result)) return false;
        protection = move(result).takeProtection();
    }
    const mutableCallback = local && syntax.kind(node).same(formLet) && headers.types().kind(storage).same(kindCallable);
    if (environment && !mutableCallback && !readCallable(syntax, sources, syntax.span(operand), reports)) return false;
    if (!writes.live()) return true;
    if (!Loans.acquire(syntax, writes, sources, syntax.span(operand), reports, null)) return false;
    if (local) Loans.bind(writes, node, access.mutable(), move(sources), node);
    else if (returning && contract !== null) Loans.bind(writes, node, access.mutable(), protection === null ? move(sources) : move(protection), scope);
    return true;
}
