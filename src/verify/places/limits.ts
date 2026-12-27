import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Edge, wayEnded, wayNo, wayYes } from "../../core/bodies/edge.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { Start, StartId } from "../../core/bodies/ways.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { beforeOperation, endedRoute, noRoute, type Points, resuming, yesRoute } from "../state/recording.js";

class Edges {
    private out: List<Uint32Vector>;
    private starts: List<IdList<Start>>;

    constructor() {
        this.out = createList<Uint32Vector>();
        this.starts = createList<IdList<Start>>();
    }

    start(this: mut<Edges>, at: uint32, id: StartId): void {
        while (rowCount(this.starts) <= at) appendRow(this.starts, new IdList<Start>());
        editRow(this.starts, at).append(id);
    }

    index(this: mut<Edges>, points: Points): void {
        if (rowCount(this.out) !== 0) return;
        for (let i: uint32 = 0; i < points.count(); i += 1) appendRow(this.out, new Uint32Vector(0xffff_ffff));
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            for (let j: uint32 = 0; j < points.incoming(i); j += 1) {
                const edge = points.predecessor(i, j);
                editRow(this.out, points.from(edge)).append(edge);
            }
        }
    }

    count(point: uint32): uint32 { return rowAt(this.out, point).count(); }
    at(point: uint32, index: uint32): uint32 { return rowAt(this.out, point).at(index); }

    // An operand is read before the operation. Its outgoing start can
    // be on that point (an arm), or at the point the operation reaches.
    name(facts: Facts, point: uint32, route: uint32): uint32 {
        if (point >= rowCount(this.starts)) return 0;
        for (let i: uint32 = 0; i < rowAt(this.starts, point).count(); i += 1) {
            const id = rowAt(this.starts, point).at(i);
            const site = facts.starts.at(id).site;
            if (is<Edge>(site)) {
                if (site.way.same(wayYes) && route !== yesRoute) continue;
                if (site.way.same(wayNo) && route !== noRoute) continue;
                if (site.way.same(wayEnded) && route !== endedRoute) continue;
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
    private states: PairIndex;
    private seen: PairIndex;
    private entries: PairIndex;
    private callers: PairIndex;
    private exits: PairIndex;
    private answers: PairIndex;
    private first: uint32;
    private grant: uint32;

    constructor(first: uint32, grant: uint32) {
        this.visits = createList<Visit>();
        this.states = new PairIndex();
        this.seen = new PairIndex();
        this.entries = new PairIndex();
        this.callers = new PairIndex();
        this.exits = new PairIndex();
        this.answers = new PairIndex();
        this.first = first;
        this.grant = grant;
    }

    private visit(this: mut<Search>, point: uint32, last: uint32, context: uint32): void {
        const next = this.states.count();
        const state = this.states.insert(point, last, next) ?? next;
        if (this.seen.insert(state, context, 0) === null) appendRow(this.visits, new Visit(point, last, context));
    }

    private enter(this: mut<Search>, from: Visit, entry: uint32, last: uint32): void {
        const next = this.entries.count() + 1;
        const key = this.entries.insert(entry, last, next) ?? next;
        this.visit(entry, last, key);
        const site = this.states.count();
        const call = this.states.insert(from.point, from.context, site) ?? site;
        if (this.callers.insert(key, call, 0) !== null) return;
        for (let i: uint32 = 0; i < this.exits.count(); i += 1) {
            if (this.exits.leftAt(i) !== key) continue;
            const finish = this.exits.rightAt(i);
            if (this.exits.valueAt(i) !== from.point) continue;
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
        if (this.exits.insert(key, end, caller) !== null) return;
        for (let i: uint32 = 0; i < this.callers.count(); i += 1) {
            if (this.callers.leftAt(i) !== key) continue;
            const call = this.callers.rightAt(i);
            if (this.states.leftAt(call) !== caller) continue;
            const context = this.states.rightAt(call);
            this.visit(to, last, context);
        }
    }

    private follow(this: mut<Search>, points: Points, from: Visit, edge: uint32, last: uint32): void {
        const to = points.to(edge);
        if (points.phase(to) === beforeOperation && points.site(to) === this.grant) {
            if (last !== 0) this.answers.insert(last, 0, 0);
            return;
        }
        const mate = points.mate(edge);
        if (mate === null) this.visit(to, last, from.context);
        else if (points.phase(to) === resuming) this.resume(from.context, mate, to, last);
        else this.enter(from, to, last);
    }

    run(this: mut<Search>, graph: Edges, points: Points, facts: Facts, reads: PairIndex): void {
        const first = this.first;
        this.visit(first, 0, 0);
        for (let i: uint32 = 0; i < rowCount(this.visits); i += 1) {
            const from: Visit = rowAt(this.visits, i);
            const point = from.point;
            const used = i !== 0 && reads.lookup(this.grant, point) !== null;
            if (graph.count(point) === 0) {
                const last = used ? graph.name(facts, point, 0) : from.last;
                if (last !== 0) this.answers.insert(last, 0, 0);
            }
            for (let j: uint32 = 0; j < graph.count(point); j += 1) {
                const edge = graph.at(point, j);
                let last = from.last;
                if (used) {
                    const route = points.route(edge);
                    last = graph.name(facts, point, route);
                    if (last === 0) last = graph.name(facts, points.to(edge), route);
                }
                this.follow(points, from, edge, last);
            }
        }
    }

    append(found: mut<IdList<Start>>, seen: mut<PairIndex>): void {
        for (let i: uint32 = 0; i < this.answers.count(); i += 1) {
            const name = this.answers.leftAt(i) - 1;
            if (seen.insert(name, 0, 0) === null) found.append(new Id<Start>(name));
        }
    }
}

export class Limits {
    private graph: Edges;
    private reads: PairIndex;
    private first: PairIndex;

    constructor() {
        this.graph = new Edges();
        this.reads = new PairIndex();
        this.first = new PairIndex();
    }

    start(this: mut<Limits>, point: uint32, id: StartId): void { this.graph.start(point, id); }

    use(this: mut<Limits>, grant: OperationId | null, point: uint32): void {
        if (grant === null || this.reads.insert(grant.position, point, 0) !== null) return;
        const prior = this.first.insert(grant.position, 0, point);
        if (prior !== null) this.first.insert(grant.position, 1, point);
    }

    find(this: mut<Limits>, points: Points, facts: Facts, grant: OperationId | null, at: uint32): Search {
        let work = new Search(at, grant === null ? 0 : grant.position);
        if (grant === null || this.first.lookup(grant.position, 0) === null) return move(work);
        const point = this.first.lookup(grant.position, 0);
        if (point !== null && point === at && this.first.lookup(grant.position, 1) === null) return move(work);
        this.graph.index(points);
        work.run(this.graph, points, facts, this.reads);
        return move(work);
    }
}
