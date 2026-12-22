import { type CrossingId, Crossings } from "./continuations.js";
import type { FragmentId } from "./fragments.js";
import { Dependencies, type InputId, View } from "./dependencies.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import { Span } from "../source/span.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Types } from "../types/formation.js";

export class State implements ImplicitlyCopyable {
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

export class Fact implements ImplicitlyCopyable {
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

export const empty = Fact.installed(new State(0));
export const partial = Fact.installed(new State(1));
export const ready = Fact.installed(new State(2));
export const uncrossed = Fact.held(null);

export function sameFact(left: Fact, right: Fact, compareProof: boolean): boolean {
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

export class Cell {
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

export class Change {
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

export function either(dependencies: mut<Dependencies | null>, first: InputId | null, second: InputId | null): InputId | null {
    if (first === null || second === null) return null;
    if (dependencies === null) throw new Error("Missing continuation inputs");
    return dependencies.join(first, second);
}

export function mergeFact(dependencies: mut<Dependencies | null>, history: mut<Crossings | null>, cell: Cell, left: Fact, right: Fact,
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
    if (type.position === original.type.position) return cell.initial;
    const inputs = dependencies === null ? null : dependencies.join(first.inputs, second.inputs);
    return Fact.refined(type, first.inputs !== null ? first.test : second.test ?? first.test, inputs);
}

export function contribution(dependencies: mut<Dependencies | null>, storage: View | null, before: Fact, after: Fact,
    reach: InputId | null, types: mut<Types>, site: Span, reports: mut<Reports>): Fact | null {
    const initial = before.view;
    const result = after.view;
    if (reach === null || initial === null || result === null || initial.test === null
        || initial.type.position === result.type.position) return after;
    if (dependencies === null || storage === null) throw new Error("Unknown conditional exit");
    const merged = types.joinCases(storage.type, initial.type, result.type, reports, site);
    if (merged === null) return null;
    if (merged.position === initial.type.position) return after;
    return Fact.refined(initial.type, initial.test, dependencies.join(initial.inputs, reach));
}

export class Arrival {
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

export class Iteration {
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
        if (this.sites.insert(node.position, 0, rowCount(this.reads)) !== null) throw new Error("Duplicate loop read");
        appendRow(this.reads, view);
    }

    read(node: NodeId): View | null {
        const index = this.sites.lookup(node.position, 0);
        return index === null ? null : rowAt(this.reads, index);
    }
}
