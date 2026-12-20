import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";

type State = "Empty" | "Partial" | "Ready";

class Cell {
    readonly local: uint32 | null;
    state: State = "Empty";
    first: State | null = null;
    second: State | null = null;

    constructor(local: uint32 | null) { this.local = local; }
}

class Change {
    readonly slot: uint32;
    readonly before: State;
    readonly after: State;

    constructor(slot: uint32, before: State, after: State) {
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

    enter(this: mut<Initialization>, reachable: boolean): void { this.reachable = reachable; }

    readableLocal(local: NodeId): boolean { return !this.reachable || this.at(local.index(), false) === "Ready"; }

    readableField(field: DeclarationId): boolean { return !this.reachable || this.field(field) === "Ready"; }

    private at(index: uint32, field: boolean): State {
        const slot = this.indices.lookup(index, field ? 1 : 0);
        return slot === null ? "Empty" : this.cells.at(slot).state;
    }

    installField(this: mut<Initialization>, id: DeclarationId): State { return this.install(id.index(), true); }

    installLocal(this: mut<Initialization>, local: NodeId): State { return this.install(local.index(), false); }

    private install(this: mut<Initialization>, index: uint32, field: boolean): State {
        const next = this.cells.count();
        const previous = this.indices.insert(index, field ? 1 : 0, next);
        if (previous === null) this.cells.append(new Cell(field ? null : index));
        const slot = previous ?? next;
        const state = this.cells.at(slot).state;
        this.transition(slot, "Ready");
        return state;
    }

    private transition(this: mut<Initialization>, slot: uint32, after: State): void {
        const cell = this.cells.at(slot);
        if (cell.state === after) return;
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

    private combine(this: mut<Initialization>, changes: List<Change>, left: boolean, right: boolean): void {
        for (let index: uint32 = 0; index < changes.count(); index += 1) {
            const slot = changes.at(index).slot;
            const cell = this.cells.at(slot);
            if (cell.first === null && cell.second === null) continue;
            const first = cell.first ?? cell.state;
            const second = cell.second ?? cell.state;
            this.transition(slot, !left ? second : !right || first === second ? first : "Partial");
            cell.first = null;
            cell.second = null;
        }
    }

    join(this: mut<Initialization>, split: mut<Split>, left: boolean, right: boolean, site: Span, reports: mut<Reports>): boolean {
        if (!this.restore(split.mark, split.second, right, site, reports)) return false;
        this.boundary = split.outer;
        this.project(split.first, true);
        this.project(split.second, false);
        this.combine(split.first, left, right);
        this.combine(split.second, left, right);
        return true;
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
