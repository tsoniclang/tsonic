import type { Slot } from "../../core/storage/slot.js";
import type { Split } from "../../core/operations/split.js";
import type { RegionId } from "../../flow/regions.js";
import type { mut, uint32 } from "../../platform/core.js";
import { appendRow, type List, popRow, rowCount } from "../../platform/list.js";
import type { Ledger } from "./access.js";
import { Entry, type Reached } from "../state/entries.js";
import { type Lending, noSupport, type SupportId } from "../state/supports.js";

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

// A second split can summarize several possible source halves with one
// region. The path still names the actual parent used in this alternative.
// Its sister remains separate even when the summary covers both.
export function separate(ledger: mut<Ledger>, held: Lending, at: Reached, other: RegionId): boolean {
    if (ledger.storage.regions.at(other).whole() === null || ledger.storage.regions.at(other).inside()) {
        return false;
    }
    const cells = at.way.needs;
    for (let i: uint32 = 0; i < ledger.supports.cells.count(cells); i += 1) {
        const parent = held.get(ledger.supports.cells.at(cells, i));
        if (parent === null) {
            continue;
        }
        const count = ledger.supports.entryCount(parent);
        ledger.work += count;
        let apart = count !== 0;
        for (let j: uint32 = 0; j < count; j += 1) {
            const source = ledger.supports.entryAt(parent, j).region;
            if (
                ledger.storage.regions.common(source, other) === null ||
                !ledger.storage.regions.overlaps(source, at.region) ||
                ledger.storage.regions.overlaps(source, other)
            ) {
                apart = false;
                break;
            }
        }
        if (apart) {
            return true;
        }
    }
    return false;
}

// The split has succeeded. The loan of its source becomes the loans of both halves, which depend on the same things.
export function halves(ledger: mut<Ledger>, row: Split, split: uint32, loans: mut<List<SupportId>>): void {
    const source = rowCount(loans) === 0 ? noSupport() : popRow(loans);
    const slot: Slot = ledger.body.rows.slots.at(row.first);
    let first = noSupport();
    let second = noSupport();
    for (let position: uint32 = 0; position < ledger.supports.entryCount(source); position += 1) {
        const entry = ledger.supports.entryAt(source, position);
        const place = around(ledger, source, entry.region);
        const whole = ledger.storage.typed(place, slot.type);
        const low = ledger.storage.half(whole, split, false);
        const high = ledger.storage.half(whole, split, true);
        first = ledger.supports.withEntry(first, new Entry(low, entry.access, entry.way.seen(null), entry.status));
        second = ledger.supports.withEntry(second, new Entry(high, entry.access, entry.way.seen(null), entry.status));
    }
    appendRow(loans, first);
    appendRow(loans, second);
}
