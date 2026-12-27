import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Action, type ActionId, ScopeExit, ResumeWaiting, type RouteId, type StartId } from "../../core/bodies/release.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Run } from "../../core/storage/run.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { Departure, Replacement } from "../places/journal.js";
import { type ListId, noReleases } from "../places/lists.js";
import type { Records } from "../places/records.js";
import { failedEnd, type Points } from "../state/recording.js";
import type { Routes } from "./routes.js";

export class WorkAt {
    private exits: List<Departure>;
    private previous: Uint32Vector;
    private heads: Uint32Vector;
    private replacements: PairIndex;
    private failures: PairIndex;

    constructor(records: Records) {
        const points: borrow<Points> = records.points;
        this.heads = zeros(points.count());
        this.previous = new Uint32Vector(0xffff_ffff);
        this.exits = createList<Departure>();
        this.replacements = new PairIndex();
        this.failures = new PairIndex();
        let local = new PairIndex();
        let crossed = new PairIndex();
        for (let i: uint32 = 0; i < records.journal.count(); i += 1) {
            const row = records.journal.at(i);
            if (!is<Departure>(row) && !is<Replacement>(row)) continue;
            const point = records.journal.pointAt(i);
            if (is<Departure>(row)) {
                // A local finalizer can be visited once per enclosing caller.
                // The same scope and interned list denote one local exit.
                // A distinct loss at this boundary is still separate work.
                const next = rowCount(this.exits);
                const at = local.insert(point, row.scope.position, next) ?? next;
                if (crossed.insert(at, row.releases.position, 1) !== null) continue;
                // A caller with no pending value still crosses the scope.
                // Keep the work at that crossing, before outer scopes.
                if (at !== next) {
                    if (row.releases.same(noReleases())) continue;
                    if (rowAt(this.exits, at).releases.same(noReleases())) {
                        exchangeRow(this.exits, at, row);
                        continue;
                    }
                }
                this.previous.append(this.heads.at(point));
                appendRow(this.exits, row);
                this.heads.replace(point, rowCount(this.exits));
            } else this.replacements.insert(point, 0, i);
        }
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            if (points.phase(i) !== failedEnd) continue;
            const from = points.from(points.predecessor(i, 0));
            this.failures.insert(from, points.failureScope(i), i);
        }
    }

    first(point: uint32): uint32 { return this.heads.at(point); }
    next(entry: uint32): uint32 { return this.previous.at(entry - 1); }
    scope(entry: uint32): Departure { return rowAt(this.exits, entry - 1); }
    replacement(point: uint32): uint32 {
        const list = this.replacements.lookup(point, 0);
        if (list === null) throw new Error("Missing occupancy of a write");
        return list;
    }
    failure(point: uint32, scope: uint32): uint32 | null { return this.failures.lookup(point, scope); }
}

// A chain starts at an action and carries the ordered scope intervals it crosses.
// Its link is one plus an index. Equal bounds denote an empty interval.
export class Chain implements ImplicitlyCopyable {
    readonly head: ActionId | null;
    readonly link: uint32;

    constructor(head: ActionId | null, link: uint32) {
        this.head = head;
        this.link = link;
    }
}

class Interval implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly first: ActionId | null;
    readonly rest: Chain;

    constructor(scope: ScopeId, first: ActionId | null, rest: Chain) {
        this.scope = scope;
        this.first = first;
        this.rest = rest;
    }
}

export class Section implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly scope: ScopeId;
    readonly failure: RouteId | null;
    readonly outside: Chain;
    readonly crosses: boolean;

    constructor(point: uint32, scope: ScopeId, failure: RouteId | null, outside: Chain, crosses: boolean) {
        this.point = point;
        this.scope = scope;
        this.failure = failure;
        this.outside = outside;
        this.crosses = crosses;
    }
}

export class Cut implements ImplicitlyCopyable {
    readonly chain: Chain;
    readonly outside: RouteId;
    readonly start: StartId;

    constructor(chain: Chain, outside: RouteId, start: StartId) {
        this.chain = chain;
        this.outside = outside;
        this.start = start;
    }
}

export class Intervals {
    private links: List<Interval>;
    private index: PairIndex;
    private chains: List<Chain>;

    constructor() {
        this.links = createList<Interval>();
        this.index = new PairIndex();
        this.chains = createList<Chain>();
    }

    enter(this: mut<Intervals>, scope: ScopeId, first: ActionId | null, rest: Chain): Chain {
        // A failed end may lose the pending return in the very scope
        // it was leaving. The suffix and that loss share one crossing.
        const outside = rest.link === 0 ? null : rowAt(this.links, rest.link - 1);
        const next = outside !== null && outside.scope.same(scope) ? outside.rest : rest;
        appendRow(this.links, new Interval(scope, first, next));
        return new Chain(first, rowCount(this.links));
    }

    record(this: mut<Intervals>, route: uint32, chain: Chain): void {
        this.index.insert(route, 0, rowCount(this.chains));
        appendRow(this.chains, chain);
    }

    chain(route: uint32): Chain {
        const at = this.index.lookup(route, 0);
        if (at === null) throw new Error("Outside continuation is not ready");
        return rowAt(this.chains, at);
    }

    spans(facts: mut<Facts>, routes: Routes, route: uint32, start: StartId, chain: Chain): Run<ScopeExit> {
        let ids = new IdList<ScopeExit>();
        let link = chain.link;
        let next = route;
        while (true) {
            while (link !== 0) {
                const row: Interval = rowAt(this.links, link - 1);
                ids.append(facts.exits.add(new ScopeExit(row.scope, start, row.first, row.rest.head)));
                link = row.rest.link;
            }
            const to = routes.at(next).to;
            if (!is<ResumeWaiting>(to)) break;
            next = facts.waiting.at(to.waiting).resume.position;
            link = this.chain(next).link;
        }
        return facts.pool.run(ids);
    }
}

// Return normally to the caller of the arm. On failure the caller has
// already been left, so the common suffix is part of the continuation.
export class Tail implements ImplicitlyCopyable {
    readonly normal: ActionId | null;
    readonly failed: ActionId | null;

    constructor(normal: ActionId | null, failed: ActionId | null) {
        this.normal = normal;
        this.failed = failed;
    }
}

function index(at: ActionId | null): uint32 { return at === null ? 0 : at.position + 1; }

// Local to one section. The action for a shared arm depends on both returns.
export class Suffixes {
    readonly lost: SlotId | null;
    private pairs: PairIndex;
    private entries: PairIndex;

    constructor(lost: SlotId | null) {
        this.lost = lost;
        this.pairs = new PairIndex();
        this.entries = new PairIndex();
    }

    key(this: mut<Suffixes>, tail: Tail): uint32 {
        const next = this.pairs.count();
        return this.pairs.insert(index(tail.normal), index(tail.failed), next) ?? next;
    }

    at(list: ListId, key: uint32): ActionId | null {
        const id = this.entries.lookup(list.position, key);
        return id === null ? null : new Id<Action>(id);
    }

    add(this: mut<Suffixes>, list: ListId, key: uint32, head: ActionId): void {
        this.entries.insert(list.position, key, head.position);
    }
}
