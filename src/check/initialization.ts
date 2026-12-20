import type { Action } from "./operations.js";
import { type Place, Places } from "./places.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Types } from "../types/formation.js";
import type { Syntax } from "../syntax/tree.js";

type State = "Empty" | "Partial" | "Ready";

type Fact = State | TypeId;

function isState(fact: Fact): fact is State {
    return fact === "Ready" || fact === "Empty" || fact === "Partial";
}

class Cell {
    readonly local: uint32 | null;
    readonly initial: Fact;
    state: Fact;
    first: Fact | null = null;
    second: Fact | null = null;

    constructor(local: uint32 | null, initial: Fact) {
        this.initial = initial;
        this.local = local;
        this.state = initial;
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
    readonly first = new List<Change>();
    readonly second = new List<Change>();

    constructor(mark: uint32, outer: uint32) {
        this.mark = mark;
        this.outer = outer;
    }
}

export class Initialization {
    readonly owner: DeclarationId | null;
    private indices = new PairIndex();
    private paths: Places | null = null;
    private cells = new List<Cell>();
    private changes = new List<Change>();
    private boundary: uint32 = 0;
    private reachable = true;
    private readyFields: uint32 = 0;
    private fields: uint32 = 0;
    private end: uint32 = 0;

    constructor(owner: DeclarationId | null, syntax: Syntax) {
        this.owner = owner;
        if (owner === null) return;
        this.end = owner.index() + 1;
        while (this.end < syntax.definitionCount() && syntax.containingDeclaration(this.end) === owner.index()) {
            if (syntax.kind(syntax.definition(this.end)) === "Field") this.fields += 1;
            this.end += 1;
        }
    }

    field(id: DeclarationId): State { return this.at(id.index(), true); }

    live(): boolean { return this.reachable; }

    enter(this: mut<Initialization>, reachable: boolean): void { this.reachable = reachable; }

    readableLocal(local: NodeId): boolean { return !this.reachable || this.at(local.index(), false) === "Ready"; }

    readableField(field: DeclarationId): boolean { return !this.reachable || this.field(field) === "Ready"; }

    private at(index: uint32, field: boolean): State {
        const slot = this.indices.lookup(index, field ? 1 : 0);
        const state = slot === null ? "Empty" : this.cells.at(slot).state;
        if (!isState(state)) throw new Error("Expected initialization fact");
        return state;
    }

    places(this: mut<Initialization>): mut<Places> {
        if (this.paths === null) this.paths = new Places();
        return this.paths;
    }

    locate(this: mut<Initialization>, syntax: Syntax, owner: NodeId, action: Action | null): Place | null {
        switch (action?.kind) {
            case "LocalRead": case "LocalCopy": case "LocalPlace":
                return this.places().root(action.local, action.storage);
            case "ParameterRead": case "ParameterCopy": case "ParameterPlace":
                return this.places().root(syntax.parameter(owner, action.parameter), action.storage);
            case "Receiver": case "ReceiverCopy": return this.places().root(owner, action.type);
            case "FieldRead": case "FieldCopy": case "FieldPlace": return action.place;
            default: return null;
        }
    }

    rootView(binding: NodeId, storage: TypeId): TypeId {
        const place = this.paths?.lookup(binding) ?? null;
        return place === null ? storage : this.view(place);
    }

    view(place: Place): TypeId {
        const slot = this.indices.lookup(place.ordinal, 2);
        if (slot === null) return place.storage;
        const fact = this.cells.at(slot).state;
        if (isState(fact)) throw new Error("Expected a type refinement");
        return fact;
    }

    refine(this: mut<Initialization>, place: Place, current: TypeId): void {
        if (place.storage.index() === current.index()) {
            this.restoreType(place);
            return;
        }
        const next = this.cells.count();
        const previous = this.indices.insert(place.ordinal, 2, next);
        if (previous === null) {
            this.cells.append(new Cell(place.root.index(), place.storage));
            this.places().track(place);
        }
        this.transition(previous ?? next, current);
    }

    private restoreType(this: mut<Initialization>, place: Place): void {
        const slot = this.indices.lookup(place.ordinal, 2);
        if (slot !== null) this.transition(slot, place.storage);
    }

    invalidateBinding(this: mut<Initialization>, binding: NodeId, site: Span, reports: mut<Reports>): boolean {
        return this.invalidate(this.paths?.lookup(binding) ?? null, true, site, reports);
    }

    invalidate(this: mut<Initialization>, place: Place | null, whole: boolean, site: Span, reports: mut<Reports>): boolean {
        if (place === null) return true;
        if (whole) this.restoreType(place);
        const paths = this.paths;
        if (paths === null || paths.trackedChildren(place) === null) return true;
        const pending = new List<Place>();
        pending.append(place);
        while (pending.count() !== 0) {
            const children = paths.trackedChildren(pending.pop());
            if (children === null) continue;
            if (!reports.admitWork("flow", children.count(), site)) return false;
            for (let index: uint32 = 0; index < children.count(); index += 1) {
                const child = children.at(index);
                this.restoreType(child);
                pending.append(child);
            }
        }
        return true;
    }

    installField(this: mut<Initialization>, id: DeclarationId): State { return this.install(id.index(), true); }

    installLocal(this: mut<Initialization>, local: NodeId): State { return this.install(local.index(), false); }

    private install(this: mut<Initialization>, index: uint32, field: boolean): State {
        const next = this.cells.count();
        const previous = this.indices.insert(index, field ? 1 : 0, next);
        if (previous === null) this.cells.append(new Cell(field ? null : index, "Empty"));
        const slot = previous ?? next;
        const state = this.cells.at(slot).state;
        if (!isState(state)) throw new Error("Expected initialization fact");
        this.transition(slot, "Ready");
        return state;
    }

    private transition(this: mut<Initialization>, slot: uint32, after: Fact): void {
        const cell = this.cells.at(slot);
        if (cell.state === after || (!isState(cell.state) && !isState(after) && cell.state.index() === after.index())) return;
        if (this.boundary !== 0 && (cell.local === null || cell.local < this.boundary)) {
            this.changes.append(new Change(slot, cell.state, after));
        }
        if (cell.local === null && after === "Ready") this.readyFields += 1;
        cell.state = after;
    }

    split(this: mut<Initialization>, statement: NodeId): Split {
        const split = new Split(this.changes.count(), this.boundary);
        this.boundary = statement.index();
        return split;
    }

    private restore(this: mut<Initialization>, mark: uint32, saved: mut<List<Change>>, normal: boolean,
        site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork("flow", this.changes.count() - mark, site)) return false;
        while (this.changes.count() > mark) {
            const change = this.changes.pop();
            const cell = this.cells.at(change.slot);
            if (normal) saved.append(change);
            if (cell.local === null && change.after === "Ready") this.readyFields -= 1;
            cell.state = change.before;
        }
        return true;
    }

    alternate(this: mut<Initialization>, split: mut<Split>, normal: boolean, site: Span, reports: mut<Reports>): boolean {
        return this.restore(split.mark, split.first, normal, site, reports);
    }

    private project(this: mut<Initialization>, changes: List<Change>, first: boolean): void {
        for (let index = changes.count(); index !== 0; index -= 1) {
            const change = changes.at(index - 1);
            const cell = this.cells.at(change.slot);
            if (first) cell.first = change.after;
            else cell.second = change.after;
        }
    }

    private combine(this: mut<Initialization>, changes: List<Change>, left: boolean, right: boolean,
        types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < changes.count(); index += 1) {
            const slot = changes.at(index).slot;
            const cell = this.cells.at(slot);
            if (cell.first === null && cell.second === null) continue;
            const first = cell.first ?? cell.state;
            const second = cell.second ?? cell.state;
            if (!left || !right || first === second) this.transition(slot, left ? first : second);
            else if (isState(first) && isState(second)) this.transition(slot, "Partial");
            else if (!isState(first) && !isState(second)) {
                if (isState(cell.initial)) throw new Error("Missing storage type");
                const result = types.joinCases(cell.initial, first, second, reports, site);
                if (result === null) return false;
                this.transition(slot, result);
            } else throw new Error("Crossed flow domains");
            cell.first = null;
            cell.second = null;
        }
        return true;
    }

    join(this: mut<Initialization>, split: mut<Split>, left: boolean, right: boolean, types: mut<Types>,
        site: Span, reports: mut<Reports>): boolean {
        if (!this.restore(split.mark, split.second, right, site, reports)) return false;
        this.boundary = split.outer;
        this.project(split.first, true);
        this.project(split.second, false);
        return this.combine(split.first, left, right, types, site, reports)
            && this.combine(split.second, left, right, types, site, reports);
    }

    readableReceiver(): boolean { return !this.reachable || this.readyFields === this.fields; }

    complete(syntax: Syntax, bindings: Bindings, exit: NodeId, reports: mut<Reports>): boolean {
        if (this.owner === null || this.readyFields === this.fields) return true;
        const start = this.owner.index() + 1;
        if (!reports.admitWork("flow", this.end - start, syntax.span(exit))) return false;
        for (let index = start; index < this.end; index += 1) {
            const field = bindings.declarationAt(index);
            if (syntax.kind(bindings.definition(field)) !== "Field" || this.field(field) === "Ready") continue;
            if (!reports.report(Finding.member("FIELD01", syntax.span(exit), syntax.span(bindings.nameNode(field))))) return false;
        }
        return false;
    }
}
