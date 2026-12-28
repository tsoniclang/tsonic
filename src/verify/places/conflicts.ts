import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type SetId } from "../../base/identity/sets.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { by, Entry, Reached, Touch } from "../state/entries.js";
import type { Crossings } from "../effects/crossings.js";
import { liveUses } from "./uses.js";
import { cuts, dependents, follows, joint, lockIdentity, viaFailedLoop } from "./overlap.js";
import { type Lending } from "../state/supports.js";
import type { Ledger } from "./access.js";

// The slots of the scope end. That breaks the loans of them outside of it, except those in the cells of `kept`.
export function part(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId, kept: SetId<Region>): void {
    if (scope.position >= ledger.outerFirst.count()) return;
    let next = ledger.outerFirst.at(scope.position);
    while (next !== 0) {
        const pair = next - 1;
        next = ledger.outerNext.at(pair);
        ledger.work += 1;
        const cell = new Id<Region>(ledger.pairs.rightAt(pair));
        if (ledger.supports.cells.contains(kept, cell)) continue;
        const region = ledger.storage.slot(new Id<Slot>(ledger.pairs.leftAt(pair)));
        const at = new Reached(region, by(kept));
        strikeCell(ledger, held, cell, at, new Touch(true, true, false));
    }
}

// Breaks the loans that do not allow this access.
export function strike(ledger: mut<Ledger>, held: mut<Lending>, at: Reached, touch: Touch): void {
    const root = ledger.storage.regions.at(at.region).root;
    let next = ledger.firsts.at(root);
    let before: uint32 = 0;
    while (next !== 0) {
        const pair: uint32 = next - 1;
        next = ledger.nexts.at(pair);
        ledger.work += 1;
        const cell = new Id<Region>(ledger.pairs.rightAt(pair));
        if (ledger.over(cell)) {
            ledger.present.replace(pair, 0);
            if (before === 0) ledger.firsts.replace(root, next);
            else ledger.nexts.replace(before - 1, next);
            if (next === 0) ledger.lasts.replace(root, before);
            continue;
        }
        before = pair + 1;
        if (!ledger.supports.cells.contains(at.way.through, cell)) strikeCell(ledger, held, cell, at, touch);
    }
}

function strikeCell(ledger: mut<Ledger>, held: mut<Lending>, cell: RegionId, at: Reached, touch: Touch): void {
    if (!touch.changes && ledger.waits(ledger.rootOf(cell))) return;
    const support = held.get(cell);
    if (support === null) return;
    const count = ledger.supports.entryCount(support);
    ledger.work += count;
    const root = ledger.rootOf(cell);
    const by = breaker(ledger, root);
    let conflicts = new IdList<Entry>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const entry = ledger.supports.entryAt(support, position);
        if (!cuts(ledger, cell, entry, at.region, touch) || !joint(ledger, held, at, cell, entry)) continue;
        if (follows(ledger, held, cell, support)) return;
        if (ledger.guards.at(root.position) !== 0 || ledger.storage.untilJoin(cell)) {
            ledger.unlocked.append(root);
            return;
        }
        // An item can carry an independent read through the loop
        // without needing the source as a continuing parent.
        if (viaFailedLoop(ledger, entry)) continue;
        conflicts.append(ledger.supports.entryId(support, position));
        ledger.makers.broken(cell, by, entry);
    }
    if (conflicts.count() === 0) return;
    const changed = ledger.supports.conflicts(support, conflicts, new Id<OperationRow>(by));
    held.set(cell, changed);
    ledger.list(cell);
    inherit(ledger, held, cell, new Id<OperationRow>(by));
}

// A way includes all required ancestors. Damage reaches each dependent
// grant in this state, before a join can replace it on just one arm.
function inherit(ledger: mut<Ledger>, held: mut<Lending>, parent: RegionId, by: OperationId): void {
    let next = ledger.firsts.at(ledger.rootOf(parent).position);
    while (next !== 0) {
        const pair = next - 1;
        next = ledger.nexts.at(pair);
        const cell = new Id<Region>(ledger.pairs.rightAt(pair));
        ledger.work += 1;
        const id = held.get(cell);
        if (id === null || parent.same(cell) || ledger.over(cell)) continue;
        const lost = dependents(ledger, id, parent);
        if (lost.count() === 0) continue;
        const changed = ledger.supports.conflicts(id, lost, by);
        held.set(cell, changed);
        ledger.list(cell);
    }
}

// A loan that begins breaks the others as if it had not waited. One that was made after it is broken now.
function breaker(ledger: Ledger, slot: SlotId): uint32 {
    const begun = ledger.begun;
    if (begun === null) return ledger.operation().position;
    const filled = ledger.scopes.filler(slot);
    return filled !== null && filled.position > begun ? ledger.operation().position : begun;
}

// The loan in the slot has waited since `by`. From now on what it refers to can change, and the loans on the way with it.
export function start(ledger: mut<Ledger>, held: mut<Lending>, slot: SlotId, by: OperationId): void {
    const reach = ledger.behind(held, slot);
    const source = ledger.storage.slot(slot);
    const own = ledger.storage.cell(source);
    ledger.begun = by.position;
    for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
        const end = rowAt(reach.ends, position);
        for (let step: uint32 = 0; step < ledger.supports.cells.count(end.way.through); step += 1) {
            const cell = ledger.supports.cells.at(end.way.through, step);
            if (!cell.same(own)) strike(ledger, held, new Reached(cell, end.way), new Touch(true, false, false));
        }
        strike(ledger, held, end, new Touch(true, true, false));
    }
    ledger.begun = null;
}

// Charge only candidates reaching a real use on this continuation.
export function witness(ledger: mut<Ledger>, held: Lending, crossings: mut<Crossings>): void {
    if (!crossings.any()) return;
    const op = ledger.operation();
    const inputs = ledger.inputs.of(op);
    for (let i: uint32 = 0; i < inputs.count(); i += 1) {
        const slot = inputs.at(i).slot;
        let next = ledger.storage.first(slot.position);
        while (next !== null) {
            const cell: RegionId = next;
            next = ledger.storage.after(cell);
            const support = held.get(cell);
            if (support === null) continue;
            const waits = ledger.supports.at(support).waits;
            const count = ledger.supports.waits.count(waits);
            ledger.work += 1 + count;
            for (let k: uint32 = 0; k < count; k += 1) crossings.require(ledger.supports.waits.at(waits, k));
        }
    }
}

// A mixed support can keep one grant across the wait and lose another.
// Mark the grant before the matched return can separate it from a use.
function crossing(ledger: mut<Ledger>, held: mut<Lending>, slot: SlotId, cell: RegionId, crossings: mut<Crossings>): void {
    const support = ledger.supportOf(held, cell);
    const count = ledger.supports.entryCount(support);
    ledger.work += 1 + count;
    const certain = ledger.guards.at(slot.position) !== 0;
    const guard = certain && ledger.body.rows.slots.at(slot).content.owned();
    let lost = new IdList<Entry>();
    let marked = support;
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = ledger.supports.entryId(support, i);
        const entry = ledger.supports.entry(id);
        if (entry.status.cut !== null) continue;
        const root = ledger.rootOf(entry.region);
        const owner: Slot = ledger.body.rows.slots.at(root);
        const role = owner.role;
        if (!guard && owner.content.owned() && !is<CaptureSlot>(role) && !ledger.evidence.guard(owner.type)) {
            if (!ledger.storage.behind(entry.region)) continue;
            if (is<InputSlot>(role)) {
                const wait = crossings.note(id, ledger.operation(), role.position);
                if (ledger.records.needsFrame(slot)) crossings.require(wait);
                else marked = ledger.supports.delay(marked, wait);
                continue;
            }
        }
        if (!certain && viaFailedLoop(ledger, entry)) continue;
        lost.append(id);
    }
    // A loop source has one finding at the suspension. A synchronous
    // guard also loses its right to a later, independent payload use.
    if (certain && lost.count() !== 0) ledger.unlocked.append(slot);
    if (lost.count() === 0 || (certain && !guard)) {
        if (!support.same(marked)) ledger.store(held, cell, marked);
        return;
    }
    const by = ledger.operation();
    const cut = ledger.supports.conflicts(marked, lost, by);
    ledger.store(held, cell, cut);
    ledger.list(cell);
    inherit(ledger, held, cell, by);
}

export function suspend(ledger: mut<Ledger>, held: mut<Lending>, crossings: mut<Crossings>): void {
    for (let position: uint32 = 0; position < ledger.lenders.count(); position += 1) {
        const slot = ledger.lenders.at(position);
        const end = ledger.scopes.end(ledger.body.rows.slots.at(slot).scope);
        ledger.work += 1;
        if (end !== null && end.position < ledger.operation().position) continue;
        ledger.storage.ofSlot(slot);
        let next = ledger.storage.first(slot.position);
        while (next !== null) {
            const cell: RegionId = next;
            next = ledger.storage.after(cell);
            liveUses(ledger, held, slot, cell);
            crossing(ledger, held, slot, cell, crossings);
        }
    }
}

// The guard that surely holds the lock already which this one takes. Null if there is none, or if it is not sure.
export function locked(ledger: mut<Ledger>, held: Lending, taken: SlotId): SlotId | null {
    const region = mutex(ledger, held, taken);
    if (region === null || ledger.guards.at(taken.position) === 0) return null;
    for (let position: uint32 = 0; position < ledger.holders.count(); position += 1) {
        const other = ledger.holders.at(position);
        ledger.work += 1;
        if (other.same(taken)) continue;
        const same = mutex(ledger, held, other);
        if (same !== null && same.same(region)) return other;
    }
    return null;
}

// The one mutex that a guard has locked.
function mutex(ledger: mut<Ledger>, held: Lending, guard: SlotId): RegionId | null {
    const cells = ledger.storage.ofSlot(guard);
    if (cells.count() !== 1) return null;
    const support = ledger.supportOf(held, cells.at(0));
    if (ledger.supports.entryCount(support) !== 1) return null;
    const entry = ledger.supports.entryAt(support, 0);
    return ledger.storage.exact(entry.region) ? lockIdentity(ledger, held, entry) : null;
}

