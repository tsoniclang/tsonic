import type { Slot } from "../core/slot.js";
import type { Split } from "../core/split.js";
import type { RegionId } from "../flow/regions.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, type List, popRow, rowCount } from "../platform/list.js";
import type { Ledger, Lending } from "./access.js";
import { Entry } from "./entries.js";
import { noSupport, Support, type SupportId } from "./supports.js";

// The same loan, but what it has of an earlier half of this split is the whole of that half.
function widened(ledger: mut<Ledger>, loan: SupportId, split: uint32): SupportId {
    const count = ledger.supports.entryCount(loan);
    let same = true;
    let result = noSupport();
    for (let position: uint32 = 0; position < count; position += 1) {
        const entry = ledger.supports.entryAt(loan, position);
        const region = ledger.storage.widened(entry.region, split);
        if (!region.same(entry.region)) same = false;
        result = ledger.supports.withEntry(result, new Entry(region, entry.access, entry.way));
    }
    ledger.work += count;
    if (same) return loan;
    const entries = ledger.supports.at(result).entries;
    const breaks = ledger.supports.at(loan).breaks;
    return ledger.supports.intern(new Support(entries, breaks));
}

// The split runs again. What it made before is not told apart from what it makes now.
function widen(ledger: mut<Ledger>, held: mut<Lending>, split: uint32): void {
    let next: uint32 = 0;
    while (true) {
        const root = ledger.storage.divided(split, next);
        if (root === null) return;
        next += 1;
        const cells = ledger.dependents(root);
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cell = cells.at(position);
            const before = held.get(cell);
            if (before === null) continue;
            const after = widened(ledger, before, split);
            if (!after.same(before)) ledger.store(held, cell, after);
        }
        ledger.work += 1 + cells.count();
    }
}

// The smallest part of a whole that has everything the source can be in it.
function around(ledger: mut<Ledger>, source: SupportId, place: RegionId): RegionId {
    let whole = place;
    const count = ledger.supports.entryCount(source);
    for (let position: uint32 = 0; position < count; position += 1) {
        const other = ledger.supports.entryAt(source, position).region;
        whole = ledger.storage.regions.common(whole, other) ?? whole;
    }
    ledger.work += count;
    return whole;
}

// The split has succeeded. The loan of its source becomes the loans of both halves, which depend on the same things.
export function halves(ledger: mut<Ledger>, held: mut<Lending>, row: Split, split: uint32, loans: mut<List<SupportId>>): void {
    widen(ledger, held, split);
    const before = rowCount(loans) === 0 ? noSupport() : popRow(loans);
    const source = widened(ledger, before, split);
    const slot: Slot = ledger.body.rows.slots.at(row.first);
    let first = noSupport();
    let second = noSupport();
    for (let position: uint32 = 0; position < ledger.supports.entryCount(source); position += 1) {
        const entry = ledger.supports.entryAt(source, position);
        const whole = around(ledger, source, entry.region);
        ledger.storage.know(whole, slot.type);
        const low = ledger.storage.half(whole, split, false);
        const high = ledger.storage.half(whole, split, true);
        first = ledger.supports.withEntry(first, new Entry(low, entry.access, entry.way.seen(null)));
        second = ledger.supports.withEntry(second, new Entry(high, entry.access, entry.way.seen(null)));
    }
    appendRow(loans, first);
    appendRow(loans, second);
}
