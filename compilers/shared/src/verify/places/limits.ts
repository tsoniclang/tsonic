import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Edge, wayEnded, wayNo, wayYes } from "../../core/bodies/edge.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { Start, StartId } from "../../core/bodies/release.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { beforeOperation, endedRoute, noRoute, type Points, resuming, yesRoute } from "../state/recording.js";

// One-based links keep insertion order without a vector per point.
class Adjacency {
    private heads: Uint32Vector;
    private tails: Uint32Vector;
    private links: Uint32Vector;
    private items: Uint32Vector;

    constructor() {
        this.heads = new Uint32Vector(0xffff_ffff);
        this.tails = new Uint32Vector(0xffff_ffff);
        this.links = new Uint32Vector(0xffff_ffff);
        this.items = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Adjacency>, point: uint32, item: uint32): void {
        this.heads.extend(point + 1);
        this.tails.extend(point + 1);
        const tail = this.tails.at(point);
        this.links.append(0);
        this.items.append(item);
        const link = this.items.count();
        if (tail === 0) {
            this.heads.replace(point, link);
        } else {
            this.links.replace(tail - 1, link);
        }
        this.tails.replace(point, link);
    }

    first(point: uint32): uint32 {
        return point < this.heads.count() ? this.heads.at(point) : 0;
    }
    after(link: uint32): uint32 {
        return this.links.at(link - 1);
    }
    item(link: uint32): uint32 {
        return this.items.at(link - 1);
    }
}

class Edges {
    out: Adjacency;
    private starts: Adjacency;
    private exits: Uint32Vector;
    private future: Uint32Vector;
    private marked: Uint32Vector;

    constructor() {
        this.out = new Adjacency();
        this.starts = new Adjacency();
        this.exits = new Uint32Vector(0xffff_ffff);
        this.future = new Uint32Vector(0xffff_ffff);
        this.marked = new Uint32Vector(0xffff_ffff);
    }

    start(this: mut<Edges>, at: uint32, id: StartId): void {
        this.starts.add(at, id.position);
    }

    index(this: mut<Edges>, points: Points): void {
        if (this.exits.count() !== 0) {
            return;
        }
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            for (let j: uint32 = 0; j < points.incoming(i); j += 1) {
                const edge = points.predecessor(i, j);
                this.out.add(points.from(edge), edge);
            }
        }
        this.future.extend(points.count());
        this.exits.extend(points.count());
        // A path to a terminal with no matched edges is possible in
        // every calling context. Other paths still need the matched walk.
        let pending = new Uint32Vector(0xffff_ffff);
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            if (this.out.first(i) !== 0) {
                continue;
            }
            this.exits.replace(i, 1);
            pending.append(i);
        }
        while (pending.count() !== 0) {
            const point = pending.pop();
            for (let i: uint32 = 0; i < points.incoming(point); i += 1) {
                const edge = points.predecessor(point, i);
                const from = points.from(edge);
                if (this.exits.at(from) !== 0 || points.mate(edge) !== null) {
                    continue;
                }
                this.exits.replace(from, 1);
                pending.append(from);
            }
        }
    }

    private mark(this: mut<Edges>, point: uint32): void {
        if (this.future.at(point) !== 0) {
            return;
        }
        this.future.replace(point, 1);
        this.marked.append(point);
    }

    // Mark only paths back from an actual use to its grant. Including
    // unmatched predecessors here can retain work but cannot drop a use.
    prepare(this: mut<Edges>, points: Points, reads: PairIndex, first: uint32, grant: uint32): void {
        while (this.marked.count() !== 0) {
            this.future.replace(this.marked.pop(), 0);
        }
        let next = first;
        while (next !== 0) {
            this.mark(reads.rightAt(next - 1));
            next = reads.valueAt(next - 1);
        }
        for (let i: uint32 = 0; i < this.marked.count(); i += 1) {
            const point = this.marked.at(i);
            if (points.phase(point) === beforeOperation && points.site(point) === grant) {
                continue;
            }
            for (let j: uint32 = 0; j < points.incoming(point); j += 1) {
                this.mark(points.from(points.predecessor(point, j)));
            }
        }
    }

    done(point: uint32, last: uint32): boolean {
        return this.future.at(point) === 0 && (last === 0 || this.exits.at(point) !== 0);
    }

    // An operand is read before the operation. Its outgoing start can
    // be on that point (an arm), or at the point the operation reaches.
    name(facts: Facts, point: uint32, route: uint32): uint32 {
        for (let i = this.starts.first(point); i !== 0; i = this.starts.after(i)) {
            const id = new Id<Start>(this.starts.item(i));
            const site = facts.starts.at(id).site;
            if (is<Edge>(site)) {
                if (site.way.same(wayYes) && route !== yesRoute) {
                    continue;
                }
                if (site.way.same(wayNo) && route !== noRoute) {
                    continue;
                }
                if (site.way.same(wayEnded) && route !== endedRoute) {
                    continue;
                }
            }
            return id.position + 1;
        }
        return 0;
    }
}

class Visit implements ImplicitlyCopyable {
    readonly point: uint32;
    // Zero if the last use is still the operation that asked.
    readonly last: uint32;
    readonly context: uint32;

    constructor(point: uint32, last: uint32, context: uint32) {
        this.point = point;
        this.last = last;
        this.context = context;
    }
}

// The identity of a local finalizer input is its entry and incoming
// limit. Its exits replay only to the callers that supplied that input.
class Search {
    private visits: List<Visit>;
    private positions: Uint32Vector;
    private states: PairIndex;
    private seen: PairIndex;
    private entries: PairIndex;
    private callers: PairIndex;
    private exits: PairIndex;
    private answers: PairIndex;
    private first: uint32;
    private grant: uint32;

    constructor() {
        this.positions = new Uint32Vector(0xffff_ffff);
        this.visits = createList<Visit>();
        this.states = new PairIndex();
        this.seen = new PairIndex();
        this.entries = new PairIndex();
        this.callers = new PairIndex();
        this.exits = new PairIndex();
        this.answers = new PairIndex();
        this.first = 0;
        this.grant = 0;
    }

    reset(this: mut<Search>, first: uint32, grant: uint32): void {
        while (rowCount(this.visits) !== 0) {
            const prior = popRow(this.visits);
            this.positions.replace(prior.point, 0);
        }
        while (this.states.count() !== 0) {
            this.states.pop();
        }
        while (this.seen.count() !== 0) {
            this.seen.pop();
        }
        while (this.entries.count() !== 0) {
            this.entries.pop();
        }
        while (this.callers.count() !== 0) {
            this.callers.pop();
        }
        while (this.exits.count() !== 0) {
            this.exits.pop();
        }
        while (this.answers.count() !== 0) {
            this.answers.pop();
        }
        this.first = first;
        this.grant = grant;
    }

    private visit(this: mut<Search>, point: uint32, last: uint32, context: uint32): void {
        this.positions.extend(point + 1);
        const position = this.positions.at(point);
        if (position === 0) {
            this.positions.replace(point, rowCount(this.visits) + 1);
        } else {
            const old: Visit = rowAt(this.visits, position - 1);
            if (old.last === last && old.context === context) {
                return;
            }
            const next = this.states.count();
            const state = this.states.insert(point, last, next) ?? next;
            if (this.seen.insert(state, context, 0) !== null) {
                return;
            }
        }
        appendRow(this.visits, new Visit(point, last, context));
    }

    private enter(this: mut<Search>, from: Visit, entry: uint32, last: uint32): void {
        const next = this.entries.count() + 1;
        const key = this.entries.insert(entry, last, next) ?? next;
        this.visit(entry, last, key);
        const site = this.states.count();
        const call = this.states.insert(from.point, from.context, site) ?? site;
        if (this.callers.insert(key, call, 0) !== null) {
            return;
        }
        for (let i: uint32 = 0; i < this.exits.count(); i += 1) {
            const source = this.exits.leftAt(i);
            if (this.states.leftAt(source) !== key || this.states.rightAt(source) !== from.point) {
                continue;
            }
            const finish = this.exits.rightAt(i);
            const to = this.states.leftAt(finish);
            const value = this.states.rightAt(finish);
            this.visit(to, value, from.context);
        }
    }

    private resume(this: mut<Search>, key: uint32, caller: uint32, to: uint32, last: uint32): void {
        if (key === 0) {
            // The observation itself is inside this waiting body.
            this.visit(to, last, 0);
            return;
        }
        const next = this.states.count();
        const end = this.states.insert(to, last, next) ?? next;
        const position = this.states.count();
        const source = this.states.insert(key, caller, position) ?? position;
        if (this.exits.insert(source, end, 0) !== null) {
            return;
        }
        for (let i: uint32 = 0; i < this.callers.count(); i += 1) {
            if (this.callers.leftAt(i) !== key) {
                continue;
            }
            const call = this.callers.rightAt(i);
            if (this.states.leftAt(call) !== caller) {
                continue;
            }
            const context = this.states.rightAt(call);
            this.visit(to, last, context);
        }
    }

    private follow(this: mut<Search>, points: Points, from: Visit, edge: uint32, last: uint32): void {
        const to = points.to(edge);
        if (points.phase(to) === beforeOperation && points.site(to) === this.grant) {
            if (last !== 0) {
                this.answers.insert(last, 0, 0);
            }
            return;
        }
        const mate = points.mate(edge);
        if (mate === null) {
            this.visit(to, last, from.context);
        } else if (points.phase(to) === resuming) {
            this.resume(from.context, mate, to, last);
        } else {
            this.enter(from, to, last);
        }
    }

    run(this: mut<Search>, graph: Edges, points: Points, facts: Facts, reads: PairIndex): void {
        const first = this.first;
        this.visit(first, 0, 0);
        for (let i: uint32 = 0; i < rowCount(this.visits); i += 1) {
            const from: Visit = rowAt(this.visits, i);
            const point = from.point;
            const used = i !== 0 && reads.lookup(this.grant, point) !== null;
            if (graph.out.first(point) === 0) {
                const last = used ? graph.name(facts, point, 0) : from.last;
                if (last !== 0) {
                    this.answers.insert(last, 0, 0);
                }
            }
            for (let j = graph.out.first(point); j !== 0; j = graph.out.after(j)) {
                const edge = graph.out.item(j);
                let last = from.last;
                if (used) {
                    const route = points.route(edge);
                    last = graph.name(facts, point, route);
                    if (last === 0) {
                        last = graph.name(facts, points.to(edge), route);
                    }
                }
                if (points.mate(edge) === null && graph.done(points.to(edge), last)) {
                    if (last !== 0) {
                        this.answers.insert(last, 0, 0);
                    }
                } else {
                    this.follow(points, from, edge, last);
                }
            }
        }
    }

    append(found: mut<IdList<Start>>, seen: mut<PairIndex>): void {
        for (let i: uint32 = 0; i < this.answers.count(); i += 1) {
            const name = this.answers.leftAt(i) - 1;
            if (seen.insert(name, 0, 0) === null) {
                found.append(new Id<Start>(name));
            }
        }
    }
}

export class Limits {
    private graph: Edges;
    private work: Search;
    private reads: PairIndex;
    private first: Uint32Vector;

    constructor() {
        this.graph = new Edges();
        this.work = new Search();
        this.reads = new PairIndex();
        this.first = new Uint32Vector(0xffff_ffff);
    }

    start(this: mut<Limits>, point: uint32, id: StartId): void {
        this.graph.start(point, id);
    }

    use(this: mut<Limits>, grant: OperationId | null, point: uint32): void {
        if (grant === null) {
            return;
        }
        this.first.extend(grant.position + 1);
        const previous = this.first.at(grant.position);
        if (this.reads.insert(grant.position, point, previous) === null) {
            this.first.replace(grant.position, this.reads.count());
        }
    }

    find(this: mut<Limits>, points: Points, facts: Facts, grant: OperationId | null, at: uint32): borrow<Search, this> {
        this.work.reset(at, grant === null ? 0 : grant.position);
        if (grant === null || grant.position >= this.first.count()) {
            return this.work;
        }
        const first = this.first.at(grant.position);
        if (first === 0 || (this.reads.rightAt(first - 1) === at && this.reads.valueAt(first - 1) === 0)) {
            return this.work;
        }
        this.graph.index(points);
        this.graph.prepare(points, this.reads, first, grant.position);
        this.work.run(this.graph, points, facts, this.reads);
        return this.work;
    }
}
