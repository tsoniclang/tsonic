import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { noMembers } from "../base/id-sets.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { OperationId, OperationRow } from "../core/operation.js";
import type { SlotId } from "../core/slot.js";
import type { Region, RegionId } from "../flow/regions.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../platform/core.js";
import type { Ledger, Lending } from "./access.js";
import type { SupportId } from "./supports.js";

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

// The slots that have ended on the edge that the walk looks at.
export class Endings {
    private rounds: Uint32Vector;
    private round: uint32;
    active: boolean;

    constructor() {
        this.rounds = new Uint32Vector(0xffff_ffff);
        this.round = 0;
        this.active = false;
    }

    start(this: mut<Endings>): void { this.round += 1; }

    add(this: mut<Endings>, slot: SlotId): void {
        while (this.rounds.count() <= slot.position) this.rounds.append(0);
        this.rounds.replace(slot.position, this.round);
    }

    private ended(ledger: Ledger, region: RegionId): boolean {
        const slot = ledger.rootOf(region).position;
        return slot < this.rounds.count() && this.rounds.at(slot) === this.round && !ledger.storage.behind(region);
    }

    // Whether the loan needs one of them.
    needed(ledger: Ledger, support: SupportId): boolean {
        if (!this.active) return false;
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const entry = ledger.supports.entryAt(support, position);
            if (this.ended(ledger, entry.region)) return true;
            for (let step: uint32 = 0; step < ledger.supports.cells.count(entry.through); step += 1) {
                if (this.ended(ledger, ledger.supports.cells.at(entry.through, step))) return true;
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

    // The nearest loan that an operation has broken by itself. Null if the loan in the cell can be used.
    cause(this: mut<Search>, ledger: mut<Ledger>, held: Lending, endings: Endings, cell: RegionId, window: Window): RegionId | null {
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

// The cells through which a loan was made.
function through(ledger: mut<Ledger>, support: SupportId): IdList<Region> {
    let all = noMembers<Region>();
    for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
        const entry = ledger.supports.entryAt(support, position);
        all = ledger.supports.cells.union(all, entry.through);
    }
    let result = new IdList<Region>();
    for (let position: uint32 = 0; position < ledger.supports.cells.count(all); position += 1) {
        result.append(ledger.supports.cells.at(all, position));
    }
    ledger.work += 1 + result.count();
    return move(result);
}

// Whether everything that has broken the loan has also broken one through which it was made.
function explained(ledger: mut<Ledger>, held: Lending, endings: Endings, support: SupportId): boolean {
    const cells = through(ledger, support);
    let all = noMembers<OperationRow>();
    let open = endings.needed(ledger, support);
    for (let position: uint32 = 0; position < cells.count(); position += 1) {
        const other = ledger.supportOf(held, cells.at(position));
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

// The loans through which it was made. The nearest one, which has the longest way itself, comes last and is taken first.
function outside(ledger: mut<Ledger>, held: Lending, support: SupportId, pending: mut<IdList<Region>>): void {
    const cells = through(ledger, support);
    let lengths = new Uint32Vector(0xffff_ffff);
    let order = new Uint32Vector(0xffff_ffff);
    for (let position: uint32 = 0; position < cells.count(); position += 1) {
        const other = ledger.supportOf(held, cells.at(position));
        lengths.append(through(ledger, other).count());
        order.append(position);
        for (let at = position; at > 0 && lengths.at(order.at(at - 1)) > lengths.at(position); at -= 1) {
            const later = order.at(at - 1);
            order.replace(at, later);
            order.replace(at - 1, position);
        }
    }
    for (let position: uint32 = 0; position < order.count(); position += 1) pending.append(cells.at(order.at(position)));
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
    const count = ledger.storage.cellCount(root);
    const holder = ledger.storage.holder(region);
    for (let position: uint32 = 0; position < count; position += 1) {
        const cell = ledger.storage.cellAt(root, position);
        if (held.get(cell) === null) continue;
        const part = holder !== null && holder.same(cell);
        const below = ledger.storage.regions.at(cell).depth >= ledger.storage.regions.at(region).depth;
        if (part || (below && ledger.storage.regions.overlaps(cell, region))) found.append(cell);
    }
    ledger.work += count;
}
