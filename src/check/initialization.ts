import { chargeAccess, chargeCandidate, chargeFlow } from "../model/charges.js";
import { issueFIELD01 } from "../model/codes.js";
import { kindNever } from "../model/type-kinds.js";
import { actBindLocal, actFieldCopy, actFieldPlace, actFieldRead, actIndexCopy, actIndexPlace, actIndexRead,
    actLocalCopy, actLocalPlace, actLocalRead, actParameterCopy, actParameterPlace, actParameterRead, actPayloadCopy,
    actPayloadPlace, actPayloadRead, actReceiver, actReceiverCopy } from "./action-kinds.js";
import { formField } from "../syntax/forms.js";
import type { LocalFlow } from "./locals.js";
import type { Invocation } from "./invocation.js";
import { NodeList } from "../model/id-lists.js";
import { type Crossing, type CrossingId, Crossings } from "./continuations.js";
import { Guards } from "./guards.js";
import { Loans } from "./loans.js";
import { type FragmentId, Holes } from "./fragments.js";
import { Dependencies, type Feedback, type InputId, repeatRound, stableRound, View } from "./dependencies.js";
import { selectedSignature, type Action, type Actions } from "./operations.js";
import { type Place, Places } from "./places.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import { move, Error, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Types } from "../types/formation.js";
import type { Syntax } from "../syntax/tree.js";

class State implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Invalid readiness");
        this.code = code;
    }

    empty(): boolean { return this.code === 0; }
    partial(): boolean { return this.code === 1; }
    ready(): boolean { return this.code === 2; }
    same(other: State): boolean { return this.code === other.code; }
}

class Fact implements ImplicitlyCopyable {
    readonly storage: State | null;
    readonly view: View | null;
    private readonly head: CrossingId | null;

    private constructor(storage: State | null, view: View | null, head: CrossingId | null) {
        this.storage = storage;
        this.view = view;
        this.head = head;
    }

    static installed(state: State): Fact { return new Fact(state, null, null); }

    static refined(type: TypeId, test: Span | null, inputs: InputId | null): Fact {
        return new Fact(null, new View(type, test, inputs), null);
    }

    static held(head: CrossingId | null): Fact { return new Fact(null, null, head); }

    readiness(): State {
        if (this.storage === null) throw new Error("Expected initialization fact");
        return this.storage;
    }

    history(): CrossingId | null {
        if (this.storage !== null || this.view !== null) throw new Error("Expected continuation holding");
        return this.head;
    }
}

const empty = Fact.installed(new State(0));
const partial = Fact.installed(new State(1));
const ready = Fact.installed(new State(2));
const uncrossed = Fact.held(null);

function sameFact(left: Fact, right: Fact, compareProof: boolean): boolean {
    if (left.storage !== null || right.storage !== null) return left.readiness().same(right.readiness());
    const first = left.view;
    const second = right.view;
    if (first === null || second === null) {
        const a = left.history();
        const b = right.history();
        return a === null ? b === null : b !== null && a.index() === b.index();
    }
    if (!first.sameInputs(second)) return false;
    if (!compareProof) return true;
    // Both proofs are local to this invocation's source unit.
    if (first.test === null) return second.test === null;
    return second.test !== null && first.test.start() === second.test.start() && first.test.end() === second.test.end();
}

class Cell {
    readonly local: uint32 | null;
    readonly fragment: FragmentId | null;
    readonly support: boolean;
    readonly backing: NodeId | null;
    readonly initial: Fact;
    state: Fact;
    first: Fact | null;
    second: Fact | null;

    constructor(local: uint32 | null, initial: Fact, fragment: FragmentId | null, support: boolean, backing: NodeId | null) {
        this.first = null;
        this.second = null;
        this.backing = backing;
        this.support = support;
        this.fragment = fragment;
        this.initial = initial;
        this.local = local;
        this.state = initial;
    }

    static storage(local: uint32 | null, initial: Fact): Cell {
        return new Cell(local, initial, null, false, null);
    }
}

class Change {
    readonly slot: uint32;
    readonly before: Fact;
    readonly after: Fact;

    constructor(slot: uint32, before: Fact, after: Fact) {
        this.slot = slot;
        this.before = before;
        this.after = after;
    }
}

export class Split {
    readonly mark: uint32;
    readonly outer: uint32;
    readonly entry: InputId | null;
    firstPath: InputId | null;
    first: List<Change>;
    second: List<Change>;

    constructor(mark: uint32, outer: uint32, entry: InputId | null) {
        this.firstPath = null;
        this.first = createList<Change>();
        this.second = createList<Change>();
        this.entry = entry;
        this.mark = mark;
        this.outer = outer;
    }
}

function either(dependencies: mut<Dependencies | null>, first: InputId | null, second: InputId | null): InputId | null {
    if (first === null || second === null) return null;
    if (dependencies === null) throw new Error("Missing continuation inputs");
    return dependencies.join(first, second);
}

function mergeFact(dependencies: mut<Dependencies | null>, history: mut<Crossings | null>, cell: Cell, left: Fact, right: Fact,
    types: mut<Types>, site: Span, reports: mut<Reports>): Fact | null {
    if (sameFact(left, right, true)) return left;
    if (left.storage !== null && right.storage !== null) {
        // Absence of backing contributes no demand. A reached conflict survives a join.
        if (cell.support && left.storage.empty()) return right;
        if (cell.support && right.storage.empty()) return left;
        return partial;
    }
    const first = left.view;
    const second = right.view;
    if (first === null || second === null) {
        const a = left.history();
        const b = right.history();
        if (a === null) return right;
        if (b === null) return left;
        if (history === null) throw new Error("Missing continuation history");
        const joined = history.join(a, b, site, reports);
        return joined === null ? null : Fact.held(joined);
    }
    const original = cell.initial.view;
    if (original === null) throw new Error("Missing initial view");
    const type = types.joinCases(original.type, first.type, second.type, reports, site);
    if (type === null) return null;
    if (type.index() === original.type.index()) return cell.initial;
    const inputs = dependencies === null ? null : dependencies.join(first.inputs, second.inputs);
    return Fact.refined(type, first.inputs !== null ? first.test : second.test ?? first.test, inputs);
}

function contribution(dependencies: mut<Dependencies | null>, storage: View | null, before: Fact, after: Fact,
    reach: InputId | null, types: mut<Types>, site: Span, reports: mut<Reports>): Fact | null {
    const initial = before.view;
    const result = after.view;
    if (reach === null || initial === null || result === null || initial.test === null
        || initial.type.index() === result.type.index()) return after;
    if (dependencies === null || storage === null) throw new Error("Unknown conditional exit");
    const merged = types.joinCases(storage.type, initial.type, result.type, reports, site);
    if (merged === null) return null;
    if (merged.index() === initial.type.index()) return after;
    return Fact.refined(initial.type, initial.test, dependencies.join(initial.inputs, reach));
}

class Arrival {
    readonly slot: uint32;
    readonly before: Fact;
    latest: uint32;
    count: uint32;
    value: Fact;

    constructor(slot: uint32, before: Fact, latest: uint32, value: Fact) {
        this.count = 1;
        this.slot = slot;
        this.before = before;
        this.latest = latest;
        this.value = value;
    }
}

export class Incoming {
    reach: InputId | null;
    rows: List<Arrival>;
    positions: PairIndex;
    paths: uint32;

    constructor() {
        this.reach = null;
        this.rows = createList<Arrival>();
        this.positions = new PairIndex();
        this.paths = 0;
    }
}

class Iteration {
    readonly entry: InputId | null;
    readonly base: uint32;
    mark: uint32;
    readonly choices: uint32;
    readonly size: uint32;
    private sites: PairIndex;
    private reads: List<View>;
    readonly boundary: uint32;
    readonly parent: uint32;

    constructor(mark: uint32, boundary: uint32, parent: uint32, dependencies: Dependencies, entry: InputId | null) {
        this.sites = new PairIndex();
        this.reads = createList<View>();
        this.entry = entry;
        this.base = mark;
        this.mark = mark;
        this.choices = dependencies.mark();
        this.size = dependencies.size();
        this.boundary = boundary;
        this.parent = parent;
    }

    observe(this: mut<Iteration>, node: NodeId, view: View): void {
        if (this.sites.insert(node.index(), 0, rowCount(this.reads)) !== null) throw new Error("Duplicate loop read");
        appendRow(this.reads, view);
    }

    read(node: NodeId): View | null {
        const index = this.sites.lookup(node.index(), 0);
        return index === null ? null : rowAt(this.reads, index);
    }
}

class LoanLocation implements ImplicitlyCopyable {
    readonly creator: uint32 | null;
    readonly binding: uint32;

    constructor(creator: uint32 | null, binding: uint32) {
        this.creator = creator;
        this.binding = binding;
    }
}

export class Initialization {
    readonly owner: DeclarationId | null;
    private gaps: Holes;
    loans: Loans | null;
    private locks: Guards | null;
    private continuation: Uint32Vector | null;
    private history: Crossings | null;
    private scoped: Uint32Vector | null;
    private indices: PairIndex;
    private paths: Places | null;
    private cells: List<Cell>;
    private changes: List<Change>;
    private boundary: uint32;
    private iterations: List<Iteration>;
    private refined: List<Place>;
    private occupied: PairIndex | null;
    private vacant: TypeId | null;
    private dependencies: Dependencies | null;
    private reachable: boolean;
    private transfers: boolean;
    private movedCaptures: NodeList | null;
    private reach: InputId | null;
    private readyFields: uint32;
    private fields: uint32;
    private end: uint32;

    private creators: List<Invocation> | null;
    private readonly arrow: NodeId | null;

    constructor(owner: DeclarationId | null, syntax: Syntax, arrow: NodeId | null) {
        this.gaps = new Holes();
        this.loans = null;
        this.locks = null;
        this.continuation = null;
        this.history = null;
        this.scoped = null;
        this.indices = new PairIndex();
        this.paths = null;
        this.cells = createList<Cell>();
        this.changes = createList<Change>();
        this.boundary = 0;
        this.iterations = createList<Iteration>();
        this.refined = createList<Place>();
        this.occupied = null;
        this.vacant = null;
        this.dependencies = null;
        this.reachable = true;
        this.transfers = false;
        this.movedCaptures = null;
        this.reach = null;
        this.readyFields = 0;
        this.fields = 0;
        this.end = 0;
        this.arrow = arrow;
        this.creators = null;
        this.owner = owner;
        if (owner === null) return;
        this.end = owner.index() + 1;
        while (this.end < syntax.definitionCount() && syntax.belongsTo(this.end, owner.index())) {
            if (syntax.kind(syntax.definition(this.end)).same(formField)) this.fields += 1;
            this.end += 1;
        }
    }

    captured(root: NodeId): boolean {
        return this.arrow !== null && root.index() < this.arrow.index();
    }

    field(id: DeclarationId): State { return this.at(id.index(), true, empty); }

    loanTable(): borrow<Loans> {
        if (this.loans === null) throw new Error("Missing invocation loans");
        return this.loans;
    }

    ensureLoans(this: mut<Initialization>): mut<Loans> {
        if (this.loans === null) this.loans = new Loans();
        return this.loans;
    }

    live(): boolean { return this.reachable; }

    enter(this: mut<Initialization>, reachable: boolean): void { this.reachable = reachable; }

    ownerState(local: NodeId, initialized: boolean): State {
        return this.at(local.index(), false, initialized ? ready : empty);
    }

    readableLocal(local: NodeId, initialized: boolean): boolean {
        return !this.reachable || this.ownerState(local, initialized).ready();
    }

    establish(this: mut<Initialization>, source: NodeId): void {
        const slot = rowCount(this.cells);
        const existing = this.indices.insert(source.index(), 5, slot);
        if (existing === null) {
            appendRow(this.cells, Cell.storage(source.index(), uncrossed));
            if (this.continuation === null) this.continuation = new Uint32Vector(0xffff_ffff);
            this.continuation.append(slot);
        } else this.transition(existing, uncrossed);
    }

    suspend(this: mut<Initialization>, cut: NodeId, site: Span, reports: mut<Reports>): boolean {
        if (this.continuation === null) return true;
        const count = this.continuation.count();
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        if (this.history === null) this.history = new Crossings();
        for (let index: uint32 = 0; index < count; index += 1) {
            if (this.continuation === null || this.history === null) throw new Error("Missing suspension history");
            const slot = this.continuation.at(index);
            const previous = rowAt(this.cells, slot).state.history();
            const next = this.history.extend(cut, previous);
            this.transition(slot, Fact.held(next));
        }
        return true;
    }

    crossing(id: CrossingId): Crossing {
        if (this.history === null) throw new Error("Missing continuation history");
        return this.history.at(id);
    }

    crossings(source: NodeId): CrossingId | null {
        const slot = this.indices.lookup(source.index(), 5);
        if (slot === null) return null;
        return rowAt(this.cells, slot).state.history();
    }

    grant(this: mut<Initialization>, local: NodeId, ordinal: uint32, lifetime: NodeId, backing: NodeId | null): void {
        const next = rowCount(this.cells);
        const existing = this.indices.insert(local.index(), 6 + ordinal, next);
        if (existing === null) {
            appendRow(this.cells, new Cell(lifetime.index(), empty, null, true, backing));
            if (backing !== null) {
                if (this.scoped === null) this.scoped = new Uint32Vector(0xffff_ffff);
                this.scoped.append(next);
            }
        }
        this.transition(existing ?? next, ready);
    }

    expire(this: mut<Initialization>, local: NodeId, ordinal: uint32): void {
        const slot = this.indices.lookup(local.index(), 6 + ordinal);
        if (slot !== null) this.transition(slot, partial);
    }

    retire(this: mut<Initialization>, local: NodeId, ordinal: uint32): void {
        const slot = this.indices.lookup(local.index(), 6 + ordinal);
        if (slot !== null) this.transition(slot, empty);
    }

    holds(local: NodeId, ordinal: uint32): boolean {
        const slot = this.indices.lookup(local.index(), 6 + ordinal);
        return slot !== null && !rowAt(this.cells, slot).state.readiness().empty();
    }

    granted(local: NodeId, ordinal: uint32): boolean {
        const slot = this.indices.lookup(local.index(), 6 + ordinal);
        return slot !== null && rowAt(this.cells, slot).state.readiness().ready();
    }

    guards(this: mut<Initialization>): mut<Guards> {
        if (this.locks === null) this.locks = new Guards();
        return this.locks;
    }

    lastGuard(): NodeId | null { return this.locks === null ? null : this.locks.last(); }

    releaseGuard(this: mut<Initialization>, binding: NodeId): void {
        if (this.locks === null) throw new Error("No guard held");
        this.locks.release(binding);
        this.expire(binding, 0);
    }

    hasTransfers(): boolean { return this.transfers; }

    observeInput(this: mut<Initialization>, site: NodeId, local: NodeId): void {
        const slot = this.indices.lookup(site.index(), 3);
        const state = this.readableLocal(local, true) ? ready : empty;
        if (slot !== null) editRow(this.cells, slot).state = state;
        else if (state.readiness().empty()) {
            this.indices.insert(site.index(), 3, rowCount(this.cells));
            appendRow(this.cells, Cell.storage(local.index(), state));
        }
    }

    readableInput(site: NodeId): boolean {
        const slot = this.indices.lookup(site.index(), 3);
        return slot === null || rowAt(this.cells, slot).state.readiness().ready();
    }

    static suspend(frame: owned<Invocation>): List<Invocation> {
        let creators = move(frame.locals.writes.creators);
        frame.locals.writes.creators = null;
        if (creators === null) creators = createList<Invocation>();
        appendRow(creators, move(frame));
        return move(creators);
    }

    static resume(frame: owned<Invocation>): Invocation | null {
        let creators = move(frame.locals.writes.creators);
        frame.locals.writes.creators = null;
        if (creators === null || rowCount(creators) === 0) return null;
        let parent = popRow(creators);
        parent.locals.writes.restoreCreators(move(creators));
        return move(parent);
    }

    restoreCreators(this: mut<Initialization>, creators: owned<List<Invocation>>): void {
        if (this.creators !== null) throw new Error("Invocation already has a creator stack");
        this.creators = move(creators);
    }

    locateLoan(root: NodeId, site: Span, reports: mut<Reports>): LoanLocation | null {
        if (!reports.admitWork(chargeAccess, 1, site)) return null;
        const local = this.loans === null ? null : this.loans.position(root);
        if (local !== null) return new LoanLocation(null, local);
        if (this.creators === null || !this.captured(root)) return null;
        for (let depth = rowCount(this.creators); depth > 0; depth -= 1) {
            if (!reports.admitWork(chargeAccess, 1, site)) return null;
            const scope: borrow<Initialization> = rowAt(this.creators, depth - 1).locals.writes;
            const binding = scope.loans === null ? null : scope.loans.position(root);
            if (binding !== null) return new LoanLocation(depth - 1, binding);
            if (!scope.captured(root)) break;
        }
        return null;
    }

    loanScope(location: owned<LoanLocation>): borrow<Initialization> {
        if (location.creator === null) return this;
        if (this.creators === null) throw new Error("Missing loan creator");
        return rowAt(this.creators, location.creator).locals.writes;
    }

    writingCallback(syntax: Syntax, root: NodeId, site: Span, reports: mut<Reports>): boolean {
        const location = this.locateLoan(root, site, reports);
        if (location === null) return false;
        const scope = this.loanScope(location);
        if (scope.loans === null) throw new Error("Missing callback loans");
        return scope.loans.writing(syntax, scope, location.binding, site, reports);
    }

    readableField(field: DeclarationId): boolean { return !this.reachable || this.field(field).ready(); }

    private at(index: uint32, field: boolean, initial: Fact): State {
        const slot = this.indices.lookup(index, field ? 1 : 0);
        const state = slot === null ? initial : rowAt(this.cells, slot).state;
        return state.readiness();
    }

    hasPlaces(): boolean { return this.paths !== null; }

    placeTable(): borrow<Places> {
        if (this.paths === null) throw new Error("Missing invocation places");
        return this.paths;
    }

    availableRoot(this: mut<Initialization>, root: NodeId, storage: TypeId, site: Span, reports: mut<Reports>): boolean {
        if (!this.reachable || this.gaps.first() === null) return true;
        const place = this.places().root(root, storage);
        return this.available(place, false, site, reports);
    }

    available(place: Place, installing: boolean, site: Span, reports: mut<Reports>): boolean {
        return this.gaps.available(this.placeTable(), place, installing, site, reports);
    }

    places(this: mut<Initialization>): mut<Places> {
        if (this.paths === null) this.paths = new Places();
        return this.paths;
    }

    locate(this: mut<Initialization>, ops: Actions, syntax: Syntax, owner: NodeId, action: Action | null): Place | null {
        if (action === null) return null;
        if (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy) || action.kind.same(actLocalPlace)) {
            return this.places().root(ops.local.get(action).local, ops.local.get(action).storage);
        }
        if (action.kind.same(actParameterRead) || action.kind.same(actParameterCopy) || action.kind.same(actParameterPlace)) {
            return this.places().root(syntax.parameter(owner, ops.parameter.get(action).parameter), ops.parameter.get(action).storage);
        }
        if (action.kind.same(actReceiver) || action.kind.same(actReceiverCopy)) return this.places().root(owner, action.type);
        if (action.kind.same(actPayloadRead) || action.kind.same(actPayloadCopy) || action.kind.same(actPayloadPlace)
            || action.kind.same(actIndexRead) || action.kind.same(actIndexCopy) || action.kind.same(actIndexPlace)
            || action.kind.same(actFieldRead) || action.kind.same(actFieldCopy) || action.kind.same(actFieldPlace)) {
            return ops.placeOf(action);
        }
        return null;
    }

    projectionBase(this: mut<Initialization>, ops: Actions, syntax: Syntax, owner: NodeId, types: Types, node: NodeId, action: Action): Place | null {
        const signature = selectedSignature(ops, action);
        if (signature === null) return this.locate(ops, syntax, owner, action);
        const access = types.resultBinding(signature).access;
        return access.value() ? null : this.places().returned(node, types, signature);
    }

    rootView(binding: NodeId, storage: TypeId): TypeId {
        const place = this.paths === null ? null : this.paths.lookup(binding, storage);
        return place === null ? storage : this.view(place);
    }

    private refinedSlot(position: uint32): uint32 {
        const slot = this.indices.lookup(rowAt(this.refined, position).id.index(), 2);
        if (slot === null) throw new Error("Lost refined place");
        return slot;
    }

    static preview(frame: owned<Invocation>, flow: mut<Initialization>, site: Span, reports: mut<Reports>): Invocation {
        if (flow.paths !== null || rowCount(flow.refined) !== 0) throw new Error("Reused preview journal");
        if (!reports.admitWork(chargeCandidate, rowCount(frame.locals.writes.refined), site)) return move(frame);
        flow.paths = move(frame.locals.writes.paths);
        frame.locals.writes.paths = null;
        frame.locals.writes.previewRefinements(flow, site);
        return move(frame);
    }

    private previewRefinements(flow: mut<Initialization>, site: Span): void {
        flow.reachable = this.reachable;
        for (let index: uint32 = 0; index < rowCount(this.refined); index += 1) {
            const view = rowAt(this.cells, this.refinedSlot(index)).state.view;
            if (view !== null && view.test !== null) flow.refine(rowAt(this.refined, index), view.type, view.test, site);
        }
    }

    restorePlaces(this: mut<Initialization>, preview: owned<LocalFlow>): void {
        if (this.paths !== null || !preview.writes.hasPlaces()) throw new Error("Missing preview handoff");
        this.paths = move(preview.writes.paths);
        preview.writes.paths = null;
    }

    view(place: Place): TypeId {
        const slot = this.indices.lookup(place.id.index(), 2);
        if (slot === null) return place.storage;
        const fact = rowAt(this.cells, slot).state.view;
        if (fact === null) throw new Error("Expected a type refinement");
        return fact.type;
    }

    deferChoice(this: mut<Initialization>, node: NodeId, site: Span, inputs: owned<List<View>>): InputId {
        if (this.dependencies === null) throw new Error("Missing loop dependencies");
        return this.dependencies.defer(node, site, move(inputs));
    }

    diagnoseChoices(this: mut<Initialization>, reports: mut<Reports>): boolean {
        if (this.dependencies === null) throw new Error("Missing loop dependencies");
        return this.dependencies.diagnose(reports);
    }

    openChoice(node: NodeId): boolean {
        return this.dependencies !== null && this.dependencies.open(node);
    }

    hasIteration(): boolean { return rowCount(this.iterations) !== 0; }

    iterationRead(node: NodeId): View | null {
        return this.iteration().read(node);
    }

    observe(this: mut<Initialization>, ops: Actions, syntax: Syntax, owner: NodeId, node: NodeId, action: Action, reports: mut<Reports>): void {
        const count = rowCount(this.iterations);
        if (count === 0 || !this.reachable) return;
        const top = count - 1;
        if (action.kind.same(actBindLocal) && syntax.localType(node) === null) {
            const value = this.iterationRead(syntax.ungroup(syntax.child(node, 1)));
            if (value !== null) editRow(this.iterations, top).observe(node, value);
            return;
        }
        if ((action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)) && action.type.index() === ops.local.get(action).storage.index()) {
            for (let depth = count; depth > 0; depth -= 1) {
                if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return;
                const enclosing = rowAt(this.iterations, depth - 1);
                if (enclosing.boundary > ops.local.get(action).local.index()) continue;
                const value = enclosing.read(ops.local.get(action).local);
                if (value !== null) editRow(this.iterations, top).observe(node, value);
                break;
            }
            return;
        }
        if (!action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy)
            && !action.kind.same(actPayloadRead) && !action.kind.same(actPayloadCopy) && !action.kind.same(actFieldRead) && !action.kind.same(actFieldCopy) && !action.kind.same(actParameterRead)
            && !action.kind.same(actParameterCopy) && !action.kind.same(actLocalRead) && !action.kind.same(actLocalCopy)) return;
        if (action.type.index() === ops.storageOf(action).index()) return;
        const place = this.locate(ops, syntax, owner, action);
        if (place === null) return;
        const slot = this.indices.lookup(place.id.index(), 2);
        if (slot === null) return;
        const state = rowAt(this.cells, slot).state.view;
        if (state !== null && state.inputs !== null) editRow(this.iterations, top).observe(node, state);
    }

    // For cleanup a moved arm contributes no payload. Readability still
    // joins separately and can remain Partial after every duty is gone.
    trackCases(this: mut<Initialization>, place: Place, types: mut<Types>, actual: TypeId): void {
        if (this.occupied === null) this.occupied = new PairIndex();
        if (this.vacant === null) this.vacant = types.primitive(kindNever);
        const next = rowCount(this.cells);
        if (this.occupied.insert(place.id.index(), 0, next) === null) {
            let cell = Cell.storage(place.root.index(), Fact.refined(place.storage, null, null));
            // A constructor may install this field in just one arm.
            if (this.owner !== null && place.depth !== 0) cell.state = Fact.refined(this.vacant, null, null);
            appendRow(this.cells, move(cell));
            this.places().track(place);
        }
        this.installCases(place, actual);
    }

    installedCases(place: Place): TypeId {
        const slot = this.occupied === null ? null : this.occupied.lookup(place.id.index(), 0);
        if (slot === null) return place.storage;
        const state = rowAt(this.cells, slot).state.view;
        if (state === null) throw new Error("Missing installed alternatives");
        return state.type;
    }

    installedRoot(binding: NodeId, storage: TypeId): TypeId {
        const place = this.occupied === null ? null : this.paths === null ? null : this.paths.lookup(binding, storage);
        return place === null ? storage : this.installedCases(place);
    }

    installCases(this: mut<Initialization>, place: Place, current: TypeId): void {
        const slot = this.occupied === null ? null : this.occupied.lookup(place.id.index(), 0);
        if (slot !== null) this.transition(slot, Fact.refined(current, null, null));
    }

    refine(this: mut<Initialization>, place: Place, current: TypeId, proof: Span | null, site: Span): void {
        this.installCases(place, current);
        if (place.storage.index() === current.index()) {
            this.restoreType(place, null);
            return;
        }
        const next = rowCount(this.cells);
        const previous = this.indices.insert(place.id.index(), 2, next);
        if (previous === null) {
            appendRow(this.cells, Cell.storage(place.root.index(), Fact.refined(place.storage, null, null)));
            appendRow(this.refined, place);
            this.places().track(place);
        }
        const slot = previous ?? next;
        const original = rowAt(this.cells, slot).state.view;
        if (original === null) throw new Error("Expected tested value");
        this.transition(slot, Fact.refined(current, proof ?? original.test ?? site, proof === null ? original.inputs : null));
    }

    private restoreType(this: mut<Initialization>, place: Place, effect: InputId | null): void {
        const slot = this.indices.lookup(place.id.index(), 2);
        if (slot === null) return;
        if (effect === null) {
            this.restoreInitial(slot);
            return;
        }
        const view = rowAt(this.cells, slot).state.view;
        if (view === null || this.dependencies === null) throw new Error("Unknown conditional write");
        if (view.type.index() === place.storage.index()) return;
        const inputs = this.dependencies.join(view.inputs, effect);
        this.transition(slot, Fact.refined(view.type, view.test, inputs));
    }

    invalidateBinding(this: mut<Initialization>, binding: NodeId, storage: TypeId, site: Span, reports: mut<Reports>): boolean {
        const place = this.paths === null ? null : this.paths.lookup(binding, storage);
        return this.invalidateAssignment(place, site, reports);
    }

    invalidateAssignment(this: mut<Initialization>, place: Place | null, site: Span, reports: mut<Reports>): boolean {
        if (place === null) return true;
        // The selected assignment still needs the previous owner's cases.
        this.restoreType(place, null);
        return this.invalidate(place, false, site, reports, null);
    }

    invalidate(this: mut<Initialization>, place: Place | null, whole: boolean, site: Span, reports: mut<Reports>,
        effect: InputId | null): boolean {
        if (place === null) return true;
        if (place.uncertain === null && whole) {
            this.restoreType(place, effect);
            this.installCases(place, place.storage);
        }
        const paths = this.placeTable();
        const first = paths.childGroup(paths.prefix(place));
        if (first === null) return true;
        let pending = new Uint32Vector(paths.groupCount());
        pending.append(first);
        while (pending.count() !== 0) {
            const group = pending.pop();
            const count = this.placeTable().childCount(group);
            if (!reports.admitWork(chargeFlow, count, site)) return false;
            for (let index: uint32 = 0; index < count; index += 1) {
                const child = this.placeTable().trackedChild(group, index);
                this.restoreType(child, effect);
                this.installCases(child, child.storage);
                const next = this.placeTable().childGroup(child);
                if (next !== null) pending.append(next);
            }
        }
        return true;
    }

    installField(this: mut<Initialization>, id: DeclarationId): State { return this.install(id.index(), true); }

    holes(): borrow<Holes> { return this.gaps; }

    spent(place: Place): boolean {
        const slot = this.indices.lookup(place.id.index(), 4);
        return slot !== null && rowAt(this.cells, slot).state.readiness().empty();
    }

    extract(this: mut<Initialization>, place: Place, site: Span, origin: Span, reports: mut<Reports>, terminal: boolean): boolean {
        if (!this.reachable) return true;
        if (!reports.admitWork(chargeFlow, 1, site) || !this.invalidate(place, true, site, reports, null)) return false;
        const next = rowCount(this.cells);
        const prior = this.indices.insert(place.id.index(), 4, next);
        if (prior === null) {
            const boundary = this.arrow !== null && this.captured(place.root) ? this.arrow : place.root;
            appendRow(this.cells, new Cell(place.root.index(), ready, this.gaps.register(place, origin, terminal, boundary),
                false, null));
        }
        this.transition(prior ?? next, empty);
        const vacant = this.vacant;
        if (vacant !== null) this.installCases(place, vacant);
        return true;
    }

    refill(this: mut<Initialization>, place: Place | null, site: Span, reports: mut<Reports>): State | null {
        if (place === null || !this.reachable || this.gaps.first() === null) return ready.readiness();
        if (!this.available(place, true, site, reports)) return null;
        const slot = this.indices.lookup(place.id.index(), 4);
        if (slot === null) return ready.readiness();
        const state = rowAt(this.cells, slot).state.readiness();
        this.transition(slot, ready);
        return state;
    }

    consumeRoot(this: mut<Initialization>, local: NodeId, storage: TypeId, site: Span, reports: mut<Reports>): boolean {
        if (!this.reachable) return true;
        if (!reports.admitWork(chargeFlow, 1, site) || !this.invalidateBinding(local, storage, site, reports)) return false;
        const vacant = this.vacant;
        if (vacant !== null) {
            const place = this.paths === null ? null : this.paths.lookup(local, storage);
            if (place !== null) this.installCases(place, vacant);
        }
        this.transfers = true;
        const next = rowCount(this.cells);
        const previous = this.indices.insert(local.index(), 0, next);
        if (previous === null) {
            appendRow(this.cells, Cell.storage(local.index(), ready));
            if (this.captured(local)) {
                if (this.movedCaptures === null) this.movedCaptures = new NodeList();
                this.movedCaptures.append(local);
            }
        }
        this.transition(previous ?? next, empty);
        return true;
    }

    missingCapture(site: Span, reports: mut<Reports>): NodeId | null {
        const roots: borrow<NodeList | null> = this.movedCaptures;
        if (roots === null || !reports.admitWork(chargeFlow, roots.count(), site)) return null;
        for (let index: uint32 = 0; index < roots.count(); index += 1) {
            const root = roots.at(index);
            if (!this.ownerState(root, true).ready()) return root;
        }
        return null;
    }

    installLocal(this: mut<Initialization>, local: NodeId, initialized: boolean): State {
        if (initialized && this.indices.lookup(local.index(), 0) === null) return ready.readiness();
        return this.install(local.index(), false);
    }

    private install(this: mut<Initialization>, index: uint32, field: boolean): State {
        const next = rowCount(this.cells);
        const previous = this.indices.insert(index, field ? 1 : 0, next);
        if (previous === null) appendRow(this.cells, Cell.storage(field ? null : index, empty));
        const slot = previous ?? next;
        const state = rowAt(this.cells, slot).state.readiness();
        this.transition(slot, ready);
        return state;
    }

    leaveScope(this: mut<Initialization>, syntax: Syntax, block: NodeId, reports: mut<Reports>): boolean {
        if (this.scoped !== null) {
            const count = this.scoped.count();
            if (!reports.admitWork(chargeFlow, count, syntax.span(block))) return false;
            for (let index: uint32 = 0; index < count; index += 1) {
                if (this.scoped === null) throw new Error("Missing scoped storage");
                const slot = this.scoped.at(index);
                const cell = rowAt(this.cells, slot);
                if (cell.state.readiness().ready() && cell.backing !== null && cell.backing.index() >= block.index()
                    && cell.local !== null && cell.local < block.index()) this.transition(slot, partial);
            }
        }
        if (this.gaps.count() === 0) return true;
        const end = syntax.span(block);
        const site = new Span(end.key(), end.end() - 1, end.end());
        if (this.gaps.complete(block, site, reports)) return true;
        if (reports.stopped() || !reports.admitWork(chargeFlow, this.gaps.count(), site)) return false;
        for (let index = this.gaps.count(); index > 0; index -= 1) {
            const place = this.gaps.leaving(index - 1, block);
            if (place === null) continue;
            const slot = this.indices.lookup(place.index(), 4);
            if (slot === null) throw new Error("Missing expired field");
            this.restoreInitial(slot);
        }
        return false;
    }

    private restoreInitial(this: mut<Initialization>, slot: uint32): void {
        const initial = rowAt(this.cells, slot).initial;
        this.transition(slot, initial);
    }

    private transition(this: mut<Initialization>, slot: uint32, after: Fact): void {
        let cell = editRow(this.cells, slot);
        if (sameFact(cell.state, after, false)) return;
        if (rowCount(this.iterations) !== 0 || (this.boundary !== 0 && (cell.fragment !== null || cell.local === null || cell.local < this.boundary))) {
            appendRow(this.changes, new Change(slot, cell.state, after));
        }
        if (cell.fragment !== null) this.gaps.set(cell.fragment, after.readiness().ready());
        if (cell.local === null && after.readiness().ready()) this.readyFields += 1;
        cell.state = after;
    }

    conditional(this: mut<Initialization>, decision: InputId): void {
        if (this.dependencies === null) throw new Error("No pending continuation");
        this.reach = this.dependencies.join(this.reach, decision);
    }

    split(this: mut<Initialization>, statement: NodeId): Split {
        const split = new Split(rowCount(this.changes), this.boundary, this.reach);
        this.boundary = statement.index();
        return move(split);
    }

    private undo(this: mut<Initialization>, change: Change): void {
        let cell = editRow(this.cells, change.slot);
        if (cell.fragment !== null) this.gaps.set(cell.fragment, change.before.readiness().ready());
        if (cell.local === null && change.after.readiness().ready()) this.readyFields -= 1;
        cell.state = change.before;
    }

    private restore(this: mut<Initialization>, mark: uint32, saved: mut<List<Change>>, normal: boolean,
        site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        while (rowCount(this.changes) > mark) {
            const change = popRow(this.changes);
            this.undo(change);
            if (normal) appendRow(saved, move(change));
        }
        return true;
    }

    alternate(this: mut<Initialization>, split: mut<Split>, normal: boolean, site: Span, reports: mut<Reports>): boolean {
        split.firstPath = this.reach;
        this.reach = split.entry;
        return this.restore(split.mark, split.first, normal, site, reports);
    }

    private project(this: mut<Initialization>, changes: List<Change>, first: boolean): void {
        for (let index = rowCount(changes); index !== 0; index -= 1) {
            const change = rowAt(changes, index - 1);
            let cell = editRow(this.cells, change.slot);
            if (first) cell.first = change.after;
            else cell.second = change.after;
        }
    }

    private combine(this: mut<Initialization>, changes: List<Change>, left: boolean, right: boolean, firstPath: InputId | null,
        types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(changes); index += 1) {
            const slot = rowAt(changes, index).slot;
            let cell = editRow(this.cells, slot);
            if (cell.first === null && cell.second === null) continue;
            const first = left && right && cell.first !== null
                ? contribution(this.dependencies, cell.initial.view, cell.state, cell.first, firstPath, types, site, reports) : cell.first ?? cell.state;
            if (first === null) return false;
            const second = left && right && cell.second !== null
                ? contribution(this.dependencies, cell.initial.view, cell.state, cell.second, this.reach, types, site, reports) : cell.second ?? cell.state;
            if (second === null) return false;
            const result = left && right ? mergeFact(this.dependencies, this.history, cell, first, second, types, site, reports) : left ? first : second;
            if (result === null) return false;
            cell.first = null;
            cell.second = null;
            this.transition(slot, result);
        }
        return true;
    }

    join(this: mut<Initialization>, split: mut<Split>, left: boolean, right: boolean, types: mut<Types>,
        site: Span, reports: mut<Reports>): boolean {
        if (!this.restore(split.mark, split.second, right, site, reports)) return false;
        this.boundary = split.outer;
        this.project(split.first, true);
        this.project(split.second, false);
        if (!this.combine(split.first, left, right, split.firstPath, types, site, reports)
            || !this.combine(split.second, left, right, split.firstPath, types, site, reports)) return false;
        if (left) this.reach = right ? either(this.dependencies, split.firstPath, this.reach) : split.firstPath;
        return true;
    }

    beginIteration(this: mut<Initialization>, body: NodeId, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.refined), site)) return false;
        if (this.dependencies === null) this.dependencies = new Dependencies();
        const loop = new Iteration(rowCount(this.changes), body.index(), this.boundary, this.dependencies, this.reach);
        appendRow(this.iterations, move(loop));
        this.boundary = body.index();
        for (let index: uint32 = 0; index < rowCount(this.refined); index += 1) {
            const slot = this.refinedSlot(index);
            const cell = rowAt(this.cells, slot);
            const value = cell.state.view;
            if (value === null || value.test === null) continue;
            const inputs = this.loopDependencies().header(value.inputs);
            this.transition(slot, Fact.refined(value.type, value.test, inputs));
        }
        const mark = this.mark();
        editLast(this.iterations).mark = mark;
        return true;
    }

    private loopDependencies(this: mut<Initialization>): mut<Dependencies> {
        if (this.dependencies === null) throw new Error("Missing loop dependencies");
        return this.dependencies;
    }

    private iteration(): borrow<Iteration> {
        const count = rowCount(this.iterations);
        if (count === 0) throw new Error("Missing iteration");
        return rowAt(this.iterations, count - 1);
    }

    rewindIteration(this: mut<Initialization>, site: Span, reports: mut<Reports>): boolean {
        const mark = this.iteration().mark;
        return this.rewind(mark, site, reports);
    }

    arrive(this: mut<Initialization>, incoming: mut<Incoming>, types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        const mark = this.iteration().mark;
        const boundary = this.iteration().boundary;
        return this.collect(mark, boundary, incoming, types, site, reports);
    }

    restoreBoundary(this: mut<Initialization>, split: Split): void {
        this.boundary = split.outer;
        this.reach = split.entry;
    }

    collect(this: mut<Initialization>, mark: uint32, boundary: uint32, incoming: mut<Incoming>,
        types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        incoming.reach = incoming.paths === 0 ? this.reach : either(this.dependencies, incoming.reach, this.reach);
        incoming.paths += 1;
        for (let index = mark; index < rowCount(this.changes); index += 1) {
            const change = rowAt(this.changes, index);
            const cell = rowAt(this.cells, change.slot);
            if (cell.local !== null && cell.local >= boundary) continue;
            const prior = incoming.positions.insert(change.slot, 0, rowCount(incoming.rows));
            if (prior !== null && rowAt(incoming.rows, prior).latest === incoming.paths) continue;
            const crossing = cell.backing !== null && cell.backing.index() >= boundary && cell.state.readiness().ready();
            const value = crossing ? partial : contribution(this.dependencies, cell.initial.view, change.before, cell.state, this.reach, types, site, reports);
            if (value === null) return false;
            if (prior === null) appendRow(incoming.rows, new Arrival(change.slot, change.before, incoming.paths, value));
            else if (!this.merge(incoming.paths, editRow(incoming.rows, prior), value, types, site, reports)) return false;
        }
        return true;
    }

    collectSupports(mark: uint32, boundary: NodeId, incoming: mut<Incoming>, site: Span, reports: mut<Reports>): boolean {
        if (incoming.paths !== 1) throw new Error("Expected a single operand exit");
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        for (let index = mark; index < rowCount(this.changes); index += 1) {
            const change = rowAt(this.changes, index);
            const cell = rowAt(this.cells, change.slot);
            if (!cell.support || cell.local === null || cell.local >= boundary.index()) continue;
            const prior = incoming.positions.insert(change.slot, 0, rowCount(incoming.rows));
            if (prior === null) appendRow(incoming.rows, new Arrival(change.slot, change.before, 1, cell.state));
            else editRow(incoming.rows, prior).value = cell.state;
        }
        return true;
    }

    include(this: mut<Initialization>, incoming: mut<Incoming>, path: Incoming, types: mut<Types>, site: Span,
        reports: mut<Reports>): boolean {
        if (path.paths !== 1) throw new Error("Expected one handler continuation");
        if (!reports.admitWork(chargeFlow, rowCount(path.rows), site)) return false;
        incoming.reach = incoming.paths === 0 ? path.reach : either(this.dependencies, incoming.reach, path.reach);
        incoming.paths += 1;
        for (let index: uint32 = 0; index < rowCount(path.rows); index += 1) {
            const row = rowAt(path.rows, index);
            const prior = incoming.positions.insert(row.slot, 0, rowCount(incoming.rows));
            if (prior === null) appendRow(incoming.rows, new Arrival(row.slot, row.before, incoming.paths, row.value));
            else if (!this.merge(incoming.paths, editRow(incoming.rows, prior), row.value, types, site, reports)) return false;
        }
        return true;
    }

    private merge(this: mut<Initialization>, path: uint32, row: mut<Arrival>, value: Fact,
        types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        const merged = mergeFact(this.dependencies, this.history, rowAt(this.cells, row.slot), row.value, value, types, site, reports);
        if (merged === null) return false;
        row.value = merged;
        row.latest = path;
        row.count += 1;
        return true;
    }

    mark(): uint32 { return rowCount(this.changes); }

    rewind(this: mut<Initialization>, mark: uint32, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.changes) - mark, site)) return false;
        while (rowCount(this.changes) > mark) {
            const change = popRow(this.changes);
            this.undo(change);
        }
        return true;
    }

    resume(this: mut<Initialization>, incoming: Incoming, types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(incoming.rows), site)) return false;
        this.reach = incoming.reach;
        for (let index: uint32 = 0; index < rowCount(incoming.rows); index += 1) {
            const row = rowAt(incoming.rows, index);
            const cell = rowAt(this.cells, row.slot);
            const value = row.count === incoming.paths ? row.value : mergeFact(this.dependencies, this.history, cell, row.before, row.value, types, site, reports);
            if (value === null) return false;
            this.transition(row.slot, value);
        }
        return true;
    }

    feedback(this: mut<Initialization>, back: Incoming, types: mut<Types>, site: Span,
        reports: mut<Reports>): Feedback | null {
        if (!reports.admitWork(chargeFlow, rowCount(back.rows), site)) return null;
        let widened = createList<Change>();
        for (let index: uint32 = 0; index < rowCount(back.rows); index += 1) {
            const row = rowAt(back.rows, index);
            const cell = rowAt(this.cells, row.slot);
            const entry = cell.state;
            if (this.dependencies === null) throw new Error("Missing loop dependencies");
            const merged = mergeFact(this.dependencies, this.history, cell, entry, row.value, types, site, reports);
            if (merged === null) return null;
            if (entry.view === null || merged.view === null) {
                if (!sameFact(entry, merged, false)) appendRow(widened, new Change(row.slot, entry, merged));
            } else if (entry.view.type.index() !== merged.view.type.index()) {
                appendRow(widened, new Change(row.slot, entry, merged));
            } else if (entry.view.inputs !== null && row.value.view !== null) {
                this.loopDependencies().link(entry.view.inputs, row.value.view.inputs);
            }
        }
        const result = rowCount(widened) !== 0 ? repeatRound : rowCount(this.iterations) === 1 ? this.loopDependencies().solve(reports) : stableRound;
        if (result === null || !result.repeat()) return result;
        const base = this.iteration().base;
        if (!this.rewind(base, site, reports)) return null;
        const loop = this.iteration();
        const entry = loop.entry;
        const choices = loop.choices;
        const size = loop.size;
        this.reach = entry;
        this.loopDependencies().rewind(choices, size);
        for (let index: uint32 = 0; index < rowCount(widened); index += 1) {
            const change = rowAt(widened, index);
            const previous = rowAt(this.cells, change.slot).state.view;
            const next = change.after.view;
            if (next === null || next.test === null) this.transition(change.slot, change.after);
            else {
                if (previous === null) throw new Error("Invalid refinement input");
                this.transition(change.slot, Fact.refined(next.type, previous.test, previous.inputs));
            }
        }
        return result;
    }

    endIteration(this: mut<Initialization>, body: NodeId, repeat: boolean, site: Span, reports: mut<Reports>): boolean {
        const loop = popRow(this.iterations);
        if (this.boundary !== loop.boundary || loop.boundary !== body.index()) throw new Error("Unclosed iteration");
        if (!repeat && rowCount(this.iterations) === 0) {
            if (!reports.admitWork(chargeFlow, rowCount(this.refined), site)) return false;
            for (let index: uint32 = 0; index < rowCount(this.refined); index += 1) {
                const slot = this.refinedSlot(index);
                const state = rowAt(this.cells, slot).state.view;
                if (state !== null && state.inputs !== null) this.transition(slot, Fact.refined(state.type, state.test, null));
            }
            this.dependencies = null;
            this.reach = null;
        }
        this.boundary = loop.parent;
        if (this.boundary === 0) {
            while (rowCount(this.changes) > loop.base) popRow(this.changes);
        }
        return true;
    }

    readableReceiver(): boolean { return !this.reachable || this.readyFields === this.fields; }

    complete(syntax: Syntax, bindings: Bindings, exit: NodeId, reports: mut<Reports>): boolean {
        if (this.owner === null || this.readyFields === this.fields) return true;
        const start = this.owner.index() + 1;
        if (!reports.admitWork(chargeFlow, this.end - start, syntax.span(exit))) return false;
        for (let index = start; index < this.end; index += 1) {
            const field = bindings.declarationAt(index);
            if (!syntax.kind(bindings.definition(field)).same(formField) || this.field(field).ready()) continue;
            if (!reports.report(Finding.member(issueFIELD01, syntax.span(exit), syntax.span(bindings.nameNode(field))))) return false;
        }
        return false;
    }
}
