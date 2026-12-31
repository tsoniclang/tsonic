import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import {
    Action,
    type ActionId,
    ByFlag,
    type Context,
    IfReady,
    type Release,
    ScopeExit,
    ResumeWaiting,
    type RouteId,
    type StartId,
} from "../../core/bodies/release.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { Departure, ReceiverInstall, Replacement } from "../places/journal.js";
import { type ListId, noReleases } from "../places/lists.js";
import type { Holdings, Records } from "../places/records.js";
import { failedEnd, type Points } from "../state/recording.js";
import type { Routes } from "./routes.js";

import type { Reports } from "../../diagnostics/reports.js";
import { Facts as FlowFacts } from "../../flow/facts.js";
import { mergedHolding } from "../obligations/holdings.js";
import type { Subject } from "../state/subjects.js";
import { joined, present, type State, unsure, whole } from "../state/state.js";
import { Standing } from "./standing.js";
import { admitted, Request } from "./release.js";

// A local departure can run under several callers. Only if they owe
// different work do we need the union of their holdings in this scope.
class Crossing {
    private held: FlowFacts<Subject, State>;
    private seen: PairIndex;
    private waited: ListId;
    private fresh: boolean;
    readonly point: uint32;
    readonly index: uint32;

    constructor(point: uint32, index: uint32) {
        this.point = point;
        this.index = index;
        this.held = new FlowFacts<Subject, State>();
        this.seen = new PairIndex();
        this.waited = noReleases();
        this.fresh = true;
    }

    observe(this: mut<Crossing>, records: mut<Records>, held: Holdings, row: Departure, call: mut<Request>): boolean {
        const count = records.scopes.ownerCount(row.scope);
        if (!admitted(records, count + records.subjects.scopeParts(row.scope), call)) {
            return false;
        }
        let open = new IdList<Subject>();
        for (let i: uint32 = 0; i < count; i += 1) {
            open.append(records.scopes.owner(row.scope, i));
        }
        while (open.count() !== 0) {
            const key = open.pop();
            const value = held.get(key);
            const next = this.fresh ? value : mergedHolding(records.subjects, key, this.held.get(key), value);
            this.held.set(key, next);
            let child = records.subjects.firstBelow(key);
            while (child !== null) {
                open.append(child);
                child = records.subjects.next(child);
            }
        }
        // Pending results have already left the holdings. Their individual
        // presence guards select the displaced payload on this invocation.
        if (!row.waited.same(noReleases()) && this.seen.insert(row.waited.position, 0, 1) === null) {
            this.waited = records.lists.append(row.waited, this.waited);
        }
        this.fresh = false;
        return true;
    }

    plan(records: mut<Records>, standing: mut<Standing>, input: mut<Holdings>, call: mut<Request>): ListId | null {
        input.undo(0);
        for (let i: uint32 = 0; i < this.held.count(); i += 1) {
            const key = this.held.keyAt(i);
            input.set(key, this.held.get(key));
        }
        const list = standing.departing(records, input, call);
        return list === null ? null : records.lists.append(this.waited, list);
    }
}

export class WorkAt {
    private exits: List<Departure>;
    private previous: Uint32Vector;
    private heads: Uint32Vector;
    private replacements: PairIndex;
    private installations: PairIndex;
    private stores: List<Replacement>;
    private failures: PairIndex;

    constructor(points: Points) {
        this.heads = zeros(points.count());
        this.previous = new Uint32Vector(0xffff_ffff);
        this.exits = createList<Departure>();
        this.replacements = new PairIndex();
        this.installations = new PairIndex();
        this.stores = createList<Replacement>();
        this.failures = new PairIndex();
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            if (points.phase(i) !== failedEnd) {
                continue;
            }
            const from = points.from(points.predecessor(i, 0));
            this.failures.insert(from, points.failureScope(i), i);
        }
    }

    collect(this: mut<WorkAt>, records: mut<Records>, held: mut<Holdings>, reports: mut<Reports>): boolean {
        let local = new PairIndex();
        let losses = new PairIndex();
        let shared = new PairIndex();
        let groups = createList<Crossing>();
        for (let i: uint32 = 0; i < records.journal.count(); i += 1) {
            const row = records.journal.at(i);
            if (is<ReceiverInstall>(row)) {
                const point = records.journal.pointAt(i);
                // A single settled visit may already be the join of both entries.
                if (!row.whole) {
                    this.installations.insert(point, 0, 1);
                } else {
                    if (!whole(row.before)) {
                        this.installations.insert(point, 1, 1);
                    }
                    if (present(row.before)) {
                        this.installations.insert(point, 2, 1);
                    }
                }
                continue;
            }
            if (!is<Departure>(row) && !is<Replacement>(row)) {
                continue;
            }
            const point = records.journal.pointAt(i);
            if (is<Replacement>(row)) {
                this.store(records, point, row);
                continue;
            }
            const next = rowCount(this.exits);
            if (row.log === null) {
                if (losses.insert(point, row.releases.position, next) !== null) {
                    continue;
                }
            } else {
                const old = local.insert(point, row.scope.position, next);
                if (old !== null) {
                    if (
                        !rowAt(this.exits, old).releases.same(row.releases) &&
                        shared.insert(point, row.scope.position, rowCount(groups)) === null
                    ) {
                        appendRow(groups, new Crossing(point, old));
                    }
                    continue;
                }
            }
            this.previous.append(this.heads.at(point));
            appendRow(this.exits, row);
            this.heads.replace(point, next + 1);
        }
        if (rowCount(groups) === 0) {
            return true;
        }
        if (!gather(records, held, reports, shared, groups)) {
            return false;
        }
        let standing = new Standing(records.body, records.scopes);
        let input = new FlowFacts<Subject, State>();
        for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
            const group: borrow<Crossing> = rowAt(groups, i);
            const row = rowAt(this.exits, group.index);
            let call = new Request(row.scope, row.edge, reports, records.points.phase(group.point) === failedEnd);
            const plan = group.plan(records, standing, input, call);
            if (plan === null) {
                return false;
            }
            const common = new Departure(row.scope, row.edge, plan, row.log, row.waited);
            exchangeRow(this.exits, group.index, common);
        }
        return true;
    }

    first(point: uint32): uint32 {
        return this.heads.at(point);
    }
    next(entry: uint32): uint32 {
        return this.previous.at(entry - 1);
    }
    scope(entry: uint32): Departure {
        return rowAt(this.exits, entry - 1);
    }
    private store(this: mut<WorkAt>, records: mut<Records>, point: uint32, row: Replacement): void {
        const index = this.replacements.insert(point, 0, rowCount(this.stores));
        if (index === null) {
            appendRow(this.stores, row);
            return;
        }
        const old: Replacement = rowAt(this.stores, index);
        const subject = row.subject;
        if (subject === null || row.before.same(old.before)) {
            return;
        }
        const before = joined(old.before, row.before);
        const owes = !row.releases.same(noReleases()) || !old.releases.same(noReleases());
        const work = owes ? records.lists.owner(subject, unsure(before)) : noReleases();
        exchangeRow(this.stores, index, new Replacement(row.operation, work, before, subject));
    }

    completesReceiver(point: uint32): boolean {
        if (this.installations.lookup(point, 0) !== null) {
            return false;
        }
        if (this.installations.lookup(point, 1) !== null) {
            return true;
        }
        if (this.installations.lookup(point, 2) === null) {
            throw new Error("Missing checked receiver installation");
        }
        return false;
    }

    conditionalReceiver(point: uint32): boolean {
        return this.completesReceiver(point) && this.installations.lookup(point, 2) !== null;
    }

    storeCount(): uint32 {
        return rowCount(this.stores);
    }

    stored(index: uint32): Replacement {
        return rowAt(this.stores, index);
    }

    replacement(points: Points, point: uint32): Replacement {
        const before = points.from(points.predecessor(point, 0));
        const index = this.replacements.lookup(before, 0);
        if (index === null) {
            throw new Error("Missing occupancy of a write");
        }
        return rowAt(this.stores, index);
    }
    failure(point: uint32, scope: uint32): uint32 | null {
        return this.failures.lookup(point, scope);
    }
}

// The settled walk is over. Restore only the snapshots required for
// differing exits, by moving backwards through the one fact log once.
function gather(
    records: mut<Records>,
    held: mut<Holdings>,
    reports: mut<Reports>,
    shared: PairIndex,
    groups: mut<List<Crossing>>,
): boolean {
    let end = held.logged();
    for (let index = records.journal.count(); index > 0; index -= 1) {
        const row = records.journal.at(index - 1);
        if (!is<Departure>(row)) {
            continue;
        }
        const log = row.log;
        if (log === null) {
            continue;
        }
        const point = records.journal.pointAt(index - 1);
        const group = shared.lookup(point, row.scope.position);
        if (group === null) {
            continue;
        }
        let call = new Request(row.scope, row.edge, reports, records.points.phase(point) === failedEnd);
        if (!admitted(records, end - log, call)) {
            return false;
        }
        while (end > log) {
            end -= 1;
            const change = held.loggedAt(end);
            held.set(change.key, change.before);
        }
        if (!editRow(groups, group).observe(records, held, row, call)) {
            return false;
        }
    }
    return true;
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
        if (at === null) {
            throw new Error("Outside continuation is not ready");
        }
        return rowAt(this.chains, at);
    }

    spans(
        facts: mut<Facts>,
        routes: Routes,
        route: uint32,
        start: StartId,
        chain: Chain,
    ): Run<ScopeExit, VerifiedPool> {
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
            if (!is<ResumeWaiting>(to)) {
                break;
            }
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

function index(at: ActionId | null): uint32 {
    return at === null ? 0 : at.position + 1;
}

// One index for the body. Pair numbers stand for exact tuples of the
// same shape. The normal destination belongs to the invoking route.
export class ReleaseSteps {
    private pairs: PairIndex;
    private actions: PairIndex;

    constructor() {
        this.pairs = new PairIndex();
        this.actions = new PairIndex();
    }

    private pair(this: mut<ReleaseSteps>, a: uint32, b: uint32): uint32 {
        const next = this.pairs.count();
        return this.pairs.insert(a, b, next) ?? next;
    }

    private cut(this: mut<ReleaseSteps>, section: Section, tail: Tail): uint32 {
        const target = section.failure;
        if (target === null) {
            throw new Error("No transfer for a fallible end");
        }
        const route = this.pair(target.position, index(tail.failed));
        const outside = this.pair(section.outside.link, section.crosses ? 1 : 0);
        return this.pair(route, outside);
    }

    continuation(this: mut<ReleaseSteps>, section: Section, context: Context, tail: Tail, fails: boolean): uint32 {
        const waiting = context.waiting;
        const closing = context.closing;
        const frame = this.pair(
            waiting === null ? 0 : waiting.position + 1,
            closing === null ? 0 : closing.position + 1,
        );
        const owner = this.pair(section.scope.position, frame);
        const failed: uint32 = fails ? this.cut(section, tail) + 1 : 0;
        const exit = this.pair(index(tail.normal), failed);
        return this.pair(owner, exit);
    }

    // A place fixes its type. A release can only clear its own presence flag.
    claim(
        this: mut<ReleaseSteps>,
        step: Release,
        clears: boolean,
        evidence: uint32 | null,
        continuation: uint32,
        next: uint32,
    ): ActionId | null {
        const when = step.when;
        const guard: uint32 = is<ByFlag>(when) ? when.flag.position + 2 : is<IfReady>(when) ? 1 : 0;
        const plain: uint32 = step.plain ? 2 : 0;
        const mask = step.construction ? plain + 4 : plain;
        const flags = this.pair(guard, clears ? mask + 1 : mask);
        const slot = this.pair(step.place.position, flags);
        const use = this.pair(slot, evidence === null ? 0 : evidence + 1);
        const known = this.actions.insert(use, continuation, next);
        return known === null ? null : new Id<Action>(known);
    }
}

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
