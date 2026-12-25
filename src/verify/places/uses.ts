import { IdList } from "../../base/identity/list.js";
import { noMembers } from "../../base/identity/sets.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Region, RegionId } from "../../flow/regions.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { Ledger } from "./access.js";
import { relays } from "../state/arms.js";
import type { Lending, SupportId } from "../state/supports.js";

// A temporary was filled by `since`. What was broken before has been reported there.
export class Window implements ImplicitlyCopyable {
    readonly since: OperationId | null;
    readonly now: OperationId;

    constructor(since: OperationId | null, now: OperationId) {
        this.since = since;
        this.now = now;
    }

    has(operation: OperationId): boolean {
        const since = this.since;
        return since === null || (since.position < operation.position && operation.position < this.now.position);
    }
}

// The slots that have ended on the edge that the walk looks at. They end one after the other.
export class Endings {
    private edge: Edge | null;
    private round: uint32;
    // The round in which each scope was left.
    private rounds: Uint32Vector;
    // The scope that is left now, and the position of the first slot in it that is still there.
    private scope: ScopeId | null;
    private rank: uint32;
    active: boolean;

    constructor() {
        this.edge = null;
        this.round = 0;
        this.rounds = new Uint32Vector(0xffff_ffff);
        this.scope = null;
        this.rank = 0;
        this.active = false;
    }

    leave(this: mut<Endings>, scope: ScopeId, edge: Edge): void {
        const last = this.edge;
        while (this.rounds.count() <= scope.position) this.rounds.append(0);
        if (last === null || !last.same(edge) || this.rounds.at(scope.position) === this.round) {
            this.edge = edge;
            this.round += 1;
        }
        this.rounds.replace(scope.position, this.round);
        this.scope = scope;
        this.rank = 0;
        this.active = true;
    }

    until(this: mut<Endings>, rank: uint32): void { this.rank = rank; }

    // All slots of the scope have ended.
    done(this: mut<Endings>): void {
        this.scope = null;
        this.active = false;
    }

    private ended(ledger: Ledger, region: RegionId): boolean {
        const slot = ledger.rootOf(region);
        const row = ledger.body.rows.slots.at(slot);
        const scope = row.scope;
        if (scope.position >= this.rounds.count() || this.rounds.at(scope.position) !== this.round) return false;
        const open = this.scope;
        if (open !== null && open.same(scope) && ledger.scopes.rank(slot) >= this.rank) return false;
        return !relays(row) && !ledger.storage.behind(region);
    }

    // Whether the loan needs one of them.
    needed(ledger: Ledger, support: SupportId): boolean {
        if (!this.active) return false;
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const entry = ledger.supports.entryAt(support, position);
            if (this.ended(ledger, entry.region)) return true;
            for (let step: uint32 = 0; step < ledger.supports.cells.count(entry.way.needs); step += 1) {
                if (this.ended(ledger, ledger.supports.cells.at(entry.way.needs, step))) return true;
            }
        }
        return false;
    }
}

// Finds out why a loan cannot be used.
export class Search {
    // The round in which each region was looked at last.
    private seen: Uint32Vector;
    private round: uint32;

    constructor() {
        this.seen = new Uint32Vector(0xffff_ffff);
        this.round = 0;
    }

    private first(this: mut<Search>, cell: RegionId): boolean {
        while (this.seen.count() <= cell.position) this.seen.append(0);
        if (this.seen.at(cell.position) === this.round) return false;
        this.seen.replace(cell.position, this.round);
        return true;
    }

    // Whether something has broken this loan and none of those that it needs.
    alone(this: mut<Search>, ledger: mut<Ledger>, held: Lending, endings: Endings, cell: RegionId, window: Window): boolean {
        const support = ledger.supportOf(held, cell);
        return broken(ledger, support, window) && !explained(ledger, held, endings, support);
    }

    // Whether a loan that this one needs is broken, in any order. Most uses end here.
    private fails(this: mut<Search>, ledger: mut<Ledger>, held: Lending, endings: Endings, cell: RegionId, window: Window): boolean {
        if (!endings.active && !ledger.damaged(held)) return false;
        this.round += 1;
        let pending = new IdList<Region>();
        this.first(cell);
        pending.append(cell);
        while (pending.count() !== 0) {
            const next = pending.pop();
            const support = ledger.supportOf(held, next);
            if (broken(ledger, support, window) || endings.needed(ledger, support)) return true;
            let near = new IdList<Region>();
            inside(ledger, held, support, near);
            const cells = ledger.supports.needs(support);
            const count = ledger.supports.cells.count(cells);
            ledger.work += 1 + count;
            for (let position: uint32 = 0; position < count; position += 1) near.append(ledger.supports.cells.at(cells, position));
            for (let position: uint32 = 0; position < near.count(); position += 1) {
                if (this.first(near.at(position))) pending.append(near.at(position));
            }
        }
        return false;
    }

    // The nearest loan that an operation has broken by itself. Null if the loan in the cell can be used.
    cause(this: mut<Search>, ledger: mut<Ledger>, held: Lending, endings: Endings, cell: RegionId, window: Window): RegionId | null {
        if (!this.fails(ledger, held, endings, cell, window)) return null;
        this.round += 1;
        let pending = new IdList<Region>();
        pending.append(cell);
        while (pending.count() !== 0) {
            const next = pending.pop();
            if (!this.first(next)) continue;
            const support = ledger.supportOf(held, next);
            const failed = broken(ledger, support, window) || endings.needed(ledger, support);
            if (failed && !explained(ledger, held, endings, support)) return next;
            inside(ledger, held, support, pending);
            outside(ledger, held, support, pending);
        }
        return null;
    }
}

function broken(ledger: Ledger, support: SupportId, window: Window): boolean {
    const breaks = ledger.supports.at(support).breaks;
    for (let position: uint32 = 0; position < ledger.supports.operations.count(breaks); position += 1) {
        if (window.has(ledger.supports.operations.at(breaks, position))) return true;
    }
    return false;
}

// Whether everything that has broken the loan has also broken one that it needs.
function explained(ledger: mut<Ledger>, held: Lending, endings: Endings, support: SupportId): boolean {
    const cells = ledger.supports.needs(support);
    const count = ledger.supports.cells.count(cells);
    ledger.work += 1 + count;
    let all = noMembers<OperationRow>();
    let open = endings.needed(ledger, support);
    for (let position: uint32 = 0; position < count; position += 1) {
        const near = ledger.supports.cells.at(cells, position);
        const other = ledger.supportOf(held, near);
        if (endings.needed(ledger, other)) open = false;
        const breaks = ledger.supports.at(other).breaks;
        all = ledger.supports.operations.union(all, breaks);
    }
    if (open) return false;
    const own = ledger.supports.at(support).breaks;
    for (let position: uint32 = 0; position < ledger.supports.operations.count(own); position += 1) {
        if (!ledger.supports.operations.contains(all, ledger.supports.operations.at(own, position))) return false;
    }
    return true;
}

// The loans that it needs. The nearest one, which has the longest way itself, comes last and is taken first.
function outside(ledger: mut<Ledger>, held: Lending, support: SupportId, pending: mut<IdList<Region>>): void {
    const cells = ledger.supports.needs(support);
    const count = ledger.supports.cells.count(cells);
    ledger.work += 1 + count;
    let lengths = new Uint32Vector(0xffff_ffff);
    let order = new Uint32Vector(0xffff_ffff);
    for (let position: uint32 = 0; position < count; position += 1) {
        const near = ledger.supports.cells.at(cells, position);
        const other = ledger.supportOf(held, near);
        const way = ledger.supports.needs(other);
        lengths.append(ledger.supports.cells.count(way));
        order.append(position);
        for (let at = position; at > 0 && lengths.at(order.at(at - 1)) > lengths.at(position); at -= 1) {
            const later = order.at(at - 1);
            order.replace(at, later);
            order.replace(at - 1, position);
        }
    }
    for (let position: uint32 = 0; position < order.count(); position += 1) {
        pending.append(ledger.supports.cells.at(cells, order.at(position)));
    }
}

// The loans inside of what it refers to.
function inside(ledger: mut<Ledger>, held: Lending, support: SupportId, pending: mut<IdList<Region>>): void {
    for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
        const region = ledger.supports.entryAt(support, position).region;
        loansIn(ledger, held, region, pending);
    }
}

// The loans that a region contains and that an operation has changed. All others can be used.
export function loansIn(ledger: mut<Ledger>, held: Lending, region: RegionId, found: mut<IdList<Region>>): void {
    const root = ledger.storage.regions.at(region).root;
    // A place somewhere inside can be any of them.
    if (ledger.storage.loose(region)) {
        const base = ledger.storage.regions.base(region);
        loansIn(ledger, held, base, found);
        return;
    }
    const holder = ledger.storage.holder(region);
    let next = ledger.storage.first(root);
    while (next !== null) {
        const cell: RegionId = next;
        next = ledger.storage.after(cell);
        ledger.work += 1;
        if (held.get(cell) === null) continue;
        const part = holder !== null && holder.same(cell);
        if (part || ledger.storage.regions.reaches(cell, region)) found.append(cell);
    }
}
