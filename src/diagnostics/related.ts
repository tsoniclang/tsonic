import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import { move, invalidRange, type borrow, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { compareSpans, type Span } from "../source/span.js";
import type { Finding } from "./finding.js";
import type { Location, SourceIndex } from "./location.js";

class RelatedSitesFields {
    readonly items: List<Location> | null;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        const related = finding.related();
        if (related === null && finding.trailCount() === 0 && requests === null) {
            this.items = null;
        } else {
            let items = createList<Location>();
            if (related !== null) appendRow(items, lines.location(related));
            for (let index: uint32 = 0; index < finding.trailCount(); index += 1) {
                appendRow(items, lines.location(finding.trailAt(index)));
            }
            if (requests !== null) {
                const first: uint32 = related !== null && compareSpans(related, rowAt(requests, 0)) === 0 ? 1 : 0;
                for (let slot: uint32 = first; slot < rowCount(requests); slot += 1) {
                    appendRow(items, lines.location(rowAt(requests, slot)));
                }
            }
            this.items = move(items);
        }
    }
}

export class RelatedSites {
    private readonly slot: PrivateRecord<RelatedSitesFields>;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.slot = storeRecord("RelatedSites", new RelatedSitesFields(finding, lines, requests));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 {
        const view = readRecord(this, this.slot, "RelatedSites");
        return view.items === null ? 0 : rowCount(view.items);
    }

    at(position: owned<uint32>): borrow<Location> {
        const view = readRecord(this, this.slot, "RelatedSites");
        if (view.items === null) invalidRange("Invalid related site");
        return rowAt(view.items, position);
    }
}
