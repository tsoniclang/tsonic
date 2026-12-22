import { legacyKind, legacyLocalType, legacyParameter, legacyUngroup, formField } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeAccess, chargeCandidate, chargeFlow } from "../diagnostics/dimensions.js";
import { issueFIELD01 } from "../diagnostics/codes.js";
import { kindNever } from "../types/domains.js";
import { actBindLocal, actFieldCopy, actFieldPlace, actFieldRead, actIndexCopy, actIndexPlace, actIndexRead,
    actLocalCopy, actLocalPlace, actLocalRead, actParameterCopy, actParameterPlace, actParameterRead, actPayloadCopy,
    actPayloadPlace, actPayloadRead, actReceiver, actReceiverCopy } from "./action-kinds.js";
import type { LocalFlow } from "./locals.js";
import type { Invocation } from "./invocation.js";
import { type NodeList } from "../syntax/node.js";
import { Guards } from "./guards.js";
import { Loans } from "./loans.js";
import { Holes } from "./fragments.js";
import type { InputId } from "./dependencies.js";
import { selectedSignature } from "./call-targets.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";
import { type Place, Places } from "./places.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Span } from "../source/span.js";
import { move, Error, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Types } from "../types/formation.js";
import type { Syntax } from "../syntax/tree.js";
import { type State, Fact, empty, ready, Cell } from "./flow-facts.js";
import { FlowJournal } from "./flow-journal.js";

class LoanLocation implements ImplicitlyCopyable {
    readonly creator: uint32 | null;
    readonly binding: uint32;

    constructor(creator: uint32 | null, binding: uint32) {
        this.creator = creator;
        this.binding = binding;
    }
}

export class Initialization {
    journal: FlowJournal;
    readonly owner: DeclarationId | null;
    loans: Loans | null;
    private locks: Guards | null;
    private paths: Places | null;
    private occupied: PairIndex | null;
    private vacant: TypeId | null;
    private reachable: boolean;
    private transfers: boolean;
    private movedCaptures: NodeList | null;
    private fields: uint32;
    private end: uint32;

    private creators: List<Invocation> | null;
    private readonly arrow: NodeId | null;

    constructor(owner: DeclarationId | null, syntax: Syntax, arrow: NodeId | null) {
        this.journal = new FlowJournal();
        this.loans = null;
        this.locks = null;
        this.paths = null;
        this.occupied = null;
        this.vacant = null;
        this.reachable = true;
        this.transfers = false;
        this.movedCaptures = null;
        this.fields = 0;
        this.end = 0;
        this.arrow = arrow;
        this.creators = null;
        this.owner = owner;
        if (owner === null) return;
        this.end = owner.position + 1;
        while (this.end < syntax.definitionCount() && syntax.belongsTo(this.end, owner.position)) {
            if (legacyKind(syntax, syntax.definition(this.end)).same(formField)) this.fields += 1;
            this.end += 1;
        }
    }

    captured(root: NodeId): boolean {
        return this.arrow !== null && root.position < this.arrow.position;
    }

    field(id: DeclarationId): State { return this.at(id.position, true, empty); }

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
        return this.at(local.position, false, initialized ? ready : empty);
    }

    readableLocal(local: NodeId, initialized: boolean): boolean {
        return !this.reachable || this.ownerState(local, initialized).ready();
    }

    guards(this: mut<Initialization>): mut<Guards> {
        if (this.locks === null) this.locks = new Guards();
        return this.locks;
    }

    lastGuard(): NodeId | null { return this.locks === null ? null : this.locks.last(); }

    releaseGuard(this: mut<Initialization>, binding: NodeId): void {
        if (this.locks === null) throw new Error("No guard held");
        this.locks.release(binding);
        this.journal.expire(binding, 0);
    }

    hasTransfers(): boolean { return this.transfers; }

    observeInput(this: mut<Initialization>, site: NodeId, local: NodeId): void {
        const slot = this.journal.indices.lookup(site.position, 3);
        const state = this.readableLocal(local, true) ? ready : empty;
        if (slot !== null) editRow(this.journal.cells, slot).state = state;
        else if (state.readiness().empty()) {
            this.journal.indices.insert(site.position, 3, rowCount(this.journal.cells));
            appendRow(this.journal.cells, Cell.storage(local.position, state));
        }
    }

    readableInput(site: NodeId): boolean {
        const slot = this.journal.indices.lookup(site.position, 3);
        return slot === null || rowAt(this.journal.cells, slot).state.readiness().ready();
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
        const slot = this.journal.indices.lookup(index, field ? 1 : 0);
        const state = slot === null ? initial : rowAt(this.journal.cells, slot).state;
        return state.readiness();
    }

    hasPlaces(): boolean { return this.paths !== null; }

    placeTable(): borrow<Places> {
        if (this.paths === null) throw new Error("Missing invocation places");
        return this.paths;
    }

    availableRoot(this: mut<Initialization>, root: NodeId, storage: TypeId, site: Span, reports: mut<Reports>): boolean {
        if (!this.reachable || this.journal.gaps.first() === null) return true;
        const place = this.places().root(root, storage);
        return this.available(place, false, site, reports);
    }

    available(place: Place, installing: boolean, site: Span, reports: mut<Reports>): boolean {
        return this.journal.gaps.available(this.placeTable(), place, installing, site, reports);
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
            return this.places().root(legacyParameter(syntax, owner, ops.parameter.get(action).parameter), ops.parameter.get(action).storage);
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

    static preview(frame: owned<Invocation>, flow: mut<Initialization>, site: Span, reports: mut<Reports>): Invocation {
        if (flow.paths !== null || rowCount(flow.journal.refined) !== 0) throw new Error("Reused preview journal");
        if (!reports.admitWork(chargeCandidate, rowCount(frame.locals.writes.journal.refined), site)) return move(frame);
        flow.paths = move(frame.locals.writes.paths);
        frame.locals.writes.paths = null;
        frame.locals.writes.previewRefinements(flow, site);
        return move(frame);
    }

    private previewRefinements(flow: mut<Initialization>, site: Span): void {
        flow.reachable = this.reachable;
        for (let index: uint32 = 0; index < rowCount(this.journal.refined); index += 1) {
            const view = rowAt(this.journal.cells, this.journal.refinedSlot(index)).state.view;
            if (view !== null && view.test !== null) flow.refine(rowAt(this.journal.refined, index), view.type, view.test, site);
        }
    }

    restorePlaces(this: mut<Initialization>, preview: owned<LocalFlow>): void {
        if (this.paths !== null || !preview.writes.hasPlaces()) throw new Error("Missing preview handoff");
        this.paths = move(preview.writes.paths);
        preview.writes.paths = null;
    }

    view(place: Place): TypeId {
        const slot = this.journal.indices.lookup(place.id.index(), 2);
        if (slot === null) return place.storage;
        const fact = rowAt(this.journal.cells, slot).state.view;
        if (fact === null) throw new Error("Expected a type refinement");
        return fact.type;
    }

    observe(this: mut<Initialization>, ops: Actions, syntax: Syntax, owner: NodeId, node: NodeId, action: Action, reports: mut<Reports>): void {
        const count = rowCount(this.journal.iterations);
        if (count === 0 || !this.reachable) return;
        const top = count - 1;
        if (action.kind.same(actBindLocal) && legacyLocalType(syntax, node) === null) {
            const value = this.journal.iterationRead(legacyUngroup(syntax, syntax.child(node, 1)));
            if (value !== null) editRow(this.journal.iterations, top).observe(node, value);
            return;
        }
        if ((action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)) && action.type.position === ops.local.get(action).storage.position) {
            for (let depth = count; depth > 0; depth -= 1) {
                if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return;
                const enclosing = rowAt(this.journal.iterations, depth - 1);
                if (enclosing.boundary > ops.local.get(action).local.position) continue;
                const value = enclosing.read(ops.local.get(action).local);
                if (value !== null) editRow(this.journal.iterations, top).observe(node, value);
                break;
            }
            return;
        }
        if (!action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy)
            && !action.kind.same(actPayloadRead) && !action.kind.same(actPayloadCopy) && !action.kind.same(actFieldRead) && !action.kind.same(actFieldCopy) && !action.kind.same(actParameterRead)
            && !action.kind.same(actParameterCopy) && !action.kind.same(actLocalRead) && !action.kind.same(actLocalCopy)) return;
        if (action.type.position === ops.storageOf(action).position) return;
        const place = this.locate(ops, syntax, owner, action);
        if (place === null) return;
        const slot = this.journal.indices.lookup(place.id.index(), 2);
        if (slot === null) return;
        const state = rowAt(this.journal.cells, slot).state.view;
        if (state !== null && state.inputs !== null) editRow(this.journal.iterations, top).observe(node, state);
    }

    // For cleanup a moved arm contributes no payload. Readability still
    // joins separately and can remain Partial after every duty is gone.
    trackCases(this: mut<Initialization>, place: Place, types: mut<Types>, actual: TypeId): void {
        if (this.occupied === null) this.occupied = new PairIndex();
        if (this.vacant === null) this.vacant = types.primitive(kindNever);
        const next = rowCount(this.journal.cells);
        if (this.occupied.insert(place.id.index(), 0, next) === null) {
            let cell = Cell.storage(place.root.position, Fact.refined(place.storage, null, null));
            // A constructor may install this field in just one arm.
            if (this.owner !== null && place.depth !== 0) cell.state = Fact.refined(this.vacant, null, null);
            appendRow(this.journal.cells, move(cell));
            this.places().track(place);
        }
        this.installCases(place, actual);
    }

    installedCases(place: Place): TypeId {
        const slot = this.occupied === null ? null : this.occupied.lookup(place.id.index(), 0);
        if (slot === null) return place.storage;
        const state = rowAt(this.journal.cells, slot).state.view;
        if (state === null) throw new Error("Missing installed alternatives");
        return state.type;
    }

    installedRoot(binding: NodeId, storage: TypeId): TypeId {
        const place = this.occupied === null ? null : this.paths === null ? null : this.paths.lookup(binding, storage);
        return place === null ? storage : this.installedCases(place);
    }

    installCases(this: mut<Initialization>, place: Place, current: TypeId): void {
        const slot = this.occupied === null ? null : this.occupied.lookup(place.id.index(), 0);
        if (slot !== null) this.journal.transition(slot, Fact.refined(current, null, null));
    }

    refine(this: mut<Initialization>, place: Place, current: TypeId, proof: Span | null, site: Span): void {
        this.installCases(place, current);
        if (place.storage.position === current.position) {
            this.journal.restoreType(place, null);
            return;
        }
        const next = rowCount(this.journal.cells);
        const previous = this.journal.indices.insert(place.id.index(), 2, next);
        if (previous === null) {
            appendRow(this.journal.cells, Cell.storage(place.root.position, Fact.refined(place.storage, null, null)));
            appendRow(this.journal.refined, place);
            this.places().track(place);
        }
        const slot = previous ?? next;
        const original = rowAt(this.journal.cells, slot).state.view;
        if (original === null) throw new Error("Expected tested value");
        this.journal.transition(slot, Fact.refined(current, proof ?? original.test ?? site, proof === null ? original.inputs : null));
    }

    invalidateBinding(this: mut<Initialization>, binding: NodeId, storage: TypeId, site: Span, reports: mut<Reports>): boolean {
        const place = this.paths === null ? null : this.paths.lookup(binding, storage);
        return this.invalidateAssignment(place, site, reports);
    }

    invalidateAssignment(this: mut<Initialization>, place: Place | null, site: Span, reports: mut<Reports>): boolean {
        if (place === null) return true;
        // The selected assignment still needs the previous owner's cases.
        this.journal.restoreType(place, null);
        return this.invalidate(place, false, site, reports, null);
    }

    invalidate(this: mut<Initialization>, place: Place | null, whole: boolean, site: Span, reports: mut<Reports>,
        effect: InputId | null): boolean {
        if (place === null) return true;
        if (place.uncertain === null && whole) {
            this.journal.restoreType(place, effect);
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
                this.journal.restoreType(child, effect);
                this.installCases(child, child.storage);
                const next = this.placeTable().childGroup(child);
                if (next !== null) pending.append(next);
            }
        }
        return true;
    }

    installField(this: mut<Initialization>, id: DeclarationId): State { return this.install(id.position, true); }

    holes(): borrow<Holes> { return this.journal.gaps; }

    spent(place: Place): boolean {
        const slot = this.journal.indices.lookup(place.id.index(), 4);
        return slot !== null && rowAt(this.journal.cells, slot).state.readiness().empty();
    }

    extract(this: mut<Initialization>, place: Place, site: Span, origin: Span, reports: mut<Reports>, terminal: boolean): boolean {
        if (!this.reachable) return true;
        if (!reports.admitWork(chargeFlow, 1, site) || !this.invalidate(place, true, site, reports, null)) return false;
        const next = rowCount(this.journal.cells);
        const prior = this.journal.indices.insert(place.id.index(), 4, next);
        if (prior === null) {
            const boundary = this.arrow !== null && this.captured(place.root) ? this.arrow : place.root;
            appendRow(this.journal.cells, new Cell(place.root.position, ready, this.journal.gaps.register(place, origin, terminal, boundary),
                false, null));
        }
        this.journal.transition(prior ?? next, empty);
        const vacant = this.vacant;
        if (vacant !== null) this.installCases(place, vacant);
        return true;
    }

    refill(this: mut<Initialization>, place: Place | null, site: Span, reports: mut<Reports>): State | null {
        if (place === null || !this.reachable || this.journal.gaps.first() === null) return ready.readiness();
        if (!this.available(place, true, site, reports)) return null;
        const slot = this.journal.indices.lookup(place.id.index(), 4);
        if (slot === null) return ready.readiness();
        const state = rowAt(this.journal.cells, slot).state.readiness();
        this.journal.transition(slot, ready);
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
        const next = rowCount(this.journal.cells);
        const previous = this.journal.indices.insert(local.position, 0, next);
        if (previous === null) {
            appendRow(this.journal.cells, Cell.storage(local.position, ready));
            if (this.captured(local)) {
                if (this.movedCaptures === null) this.movedCaptures = new IdList<Node>();
                this.movedCaptures.append(local);
            }
        }
        this.journal.transition(previous ?? next, empty);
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
        if (initialized && this.journal.indices.lookup(local.position, 0) === null) return ready.readiness();
        return this.install(local.position, false);
    }

    private install(this: mut<Initialization>, index: uint32, field: boolean): State {
        const next = rowCount(this.journal.cells);
        const previous = this.journal.indices.insert(index, field ? 1 : 0, next);
        if (previous === null) appendRow(this.journal.cells, Cell.storage(field ? null : index, empty));
        const slot = previous ?? next;
        const state = rowAt(this.journal.cells, slot).state.readiness();
        this.journal.transition(slot, ready);
        return state;
    }

    readableReceiver(): boolean { return !this.reachable || this.journal.readyFields === this.fields; }

    complete(syntax: Syntax, bindings: Bindings, exit: NodeId, reports: mut<Reports>): boolean {
        if (this.owner === null || this.journal.readyFields === this.fields) return true;
        const start = this.owner.position + 1;
        if (!reports.admitWork(chargeFlow, this.end - start, syntax.span(exit))) return false;
        for (let index = start; index < this.end; index += 1) {
            const field = bindings.declarationAt(index);
            if (!legacyKind(syntax, bindings.definition(field)).same(formField) || this.field(field).ready()) continue;
            if (!reports.report(Finding.plain(issueFIELD01, syntax.span(exit), syntax.span(bindings.nameNode(field))))) return false;
        }
        return false;
    }
}
