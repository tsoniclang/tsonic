import { PairIndex } from "../../base/identity/pair-index.js";
import { type borrow, Error, is, move } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Building, type ExpressionId, Read } from "../../typing/rows/expressions.js";
import type { Range } from "../../typing/context/requests.js";
import { SlotName } from "../../core/storage/slot.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { Enclosed, slotName } from "./frame.js";

export class Fragment {
    readonly rows: borrow<TypedRows, rows>;
    readonly range: borrow<Range, range>;
    readonly input: ExpressionId;

    constructor(rows: TypedRows, range: Range, input: ExpressionId) {
        this.rows = rows;
        this.range = range;
        this.input = input;
    }
}

// The verifier needs the original identity and access. No environment is supplied to this root.
export function freePlaces(rows: TypedRows, range: Range): List<Enclosed> {
    let seen = new PairIndex();
    let inputs = createList<Enclosed>();
    for (let i = range.first; i < range.end; i += 1) {
        i = range.next(i);
        const id = rows.expressionAt(i);
        const row = rows.expressions.at(id);
        const form = row.meaning;
        if (!is<Read | Building>(form)) {
            continue;
        }
        const region = rows.places.at(id);
        if (region === null) {
            throw new Error("A free local needs a region");
        }
        if (seen.insert(region.position, 0, 0) !== null) {
            continue;
        }
        if (is<Building>(form)) {
            const name = new SlotName("this", new Origin(row.node, roleWritten));
            appendRow(inputs, new Enclosed(row.type, ownedPassing, name, region));
        } else {
            const local = rows.locals.at(form.local);
            appendRow(inputs, new Enclosed(local.type, local.content, slotName(local, roleWritten), region));
        }
    }
    return move(inputs);
}
