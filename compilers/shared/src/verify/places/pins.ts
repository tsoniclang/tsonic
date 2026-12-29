import { strike } from "./conflicts.js";
import type { mut, uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Ledger } from "./access.js";
import { Access, Entry, granted, type Reach, Touch } from "../state/entries.js";
import { type Lending, noSupport, type SupportId } from "../state/supports.js";

// A pin reads which place this is, and nothing inside of it. So it ends the loans for change that could make it another
// place: those of the place, of what is around it, and of the loans on the way. The result holds the place from now on.
export function hold(ledger: mut<Ledger>, held: mut<Lending>, reach: Reach): SupportId {
    const touch = new Touch(false, false, true);
    for (let position: uint32 = 0; position < rowCount(reach.crossed); position += 1) {
        strike(ledger, held, rowAt(reach.crossed, position), touch);
    }
    let support = noSupport();
    for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
        const end = rowAt(reach.ends, position);
        strike(ledger, held, end, touch);
        const status = granted(ledger.operation());
        support = ledger.supports.withEntry(
            support,
            new Entry(end.region, new Access(false, true, false), end.way.seen(null), status),
        );
    }
    return support;
}
