import { chargeBinding } from "../../diagnostics/dimensions.js";
import { type NodeList } from "../../syntax/nodes/node.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import { invalidRange, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export class CaptureUse implements ImplicitlyCopyable {
    readonly occurrence: NodeId;
    readonly root: NodeId;

    constructor(occurrence: NodeId, root: NodeId) {
        this.occurrence = occurrence;
        this.root = root;
    }
}

export class Captures {
    private slots: PairIndex;
    private rows: List<List<CaptureUse>>;

    constructor() {
        this.slots = new PairIndex();
        this.rows = createList<List<CaptureUse>>();
    }

    count(arrow: NodeId): uint32 {
        const index = this.slots.lookup(arrow.position, 0);
        return index === null ? 0 : rowCount(rowAt(this.rows, index));
    }

    at(arrow: NodeId, position: uint32): CaptureUse {
        const index = this.slots.lookup(arrow.position, 0);
        if (index === null) {
            invalidRange("Missing capture");
        }
        return rowAt(rowAt(this.rows, index), position);
    }

    record(
        this: mut<Captures>,
        syntax: Syntax,
        arrows: NodeList,
        occurrence: NodeId,
        root: NodeId,
        reports: mut<Reports>,
    ): boolean {
        for (let depth = arrows.count(); depth > 0; depth -= 1) {
            const arrow = arrows.at(depth - 1);
            if (root.position >= arrow.position && root.position < syntax.subtreeEnd(arrow)) {
                break;
            }
            if (!reports.admitWork(chargeBinding, 1, syntax.span(occurrence))) {
                return false;
            }
            const next = rowCount(this.rows);
            const slot = this.slots.insert(arrow.position, 0, next);
            if (slot === null) {
                appendRow(this.rows, createList<CaptureUse>());
            }
            appendRow(editRow(this.rows, slot ?? next), new CaptureUse(occurrence, root));
        }
        return true;
    }
}
