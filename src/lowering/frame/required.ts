import { PairIndex } from "../../base/identity/pair-index.js";
import { type borrow, Error, is, move } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId, Read } from "../../typing/rows/expressions.js";
import type { Range } from "../../typing/context/requests.js";
import { roleWritten } from "../../core/storage/origin.js";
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
        const form = rows.expressions.at(id).meaning;
        if (!is<Read>(form)) continue;
        const region = rows.places.at(id);
        if (region === null) throw new Error("A free local needs a region");
        if (seen.insert(region.position, 0, 0) !== null) continue;
        const local = rows.locals.at(form.local);
        appendRow(inputs, new Enclosed(local.type, local.content, slotName(local, roleWritten), region));
    }
    return move(inputs);
}
