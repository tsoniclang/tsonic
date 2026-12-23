import { PairIndex } from "../base/pair-index.js";
import { issueCONST03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, type mut, type uint32 } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import type { TypedRows } from "./body.js";
import { type ExpressionId, Read, Required } from "./expressions.js";

export const runningValue = "It uses a value that is known only when the program runs.";

// Each nested request belongs to its own body. Keep its result in the surrounding range.
export class Range {
    readonly first: uint32;
    readonly end: uint32;
    private skips: PairIndex;

    constructor(rows: TypedRows, first: uint32, end: uint32) {
        this.first = first;
        this.end = end;
        let skips = new PairIndex();
        let cursor = end;
        while (rows.hasRequests && cursor > first) {
            cursor -= 1;
            const form = rows.expressions.at(rows.expressionAt(cursor)).meaning;
            if (!is<Required>(form)) continue;
            skips.insert(form.first, 0, cursor);
            cursor = form.first;
        }
        this.skips = move(skips);
    }

    next(position: uint32): uint32 { return this.skips.lookup(position, 0) ?? position; }

    eligible(syntax: Syntax, rows: TypedRows, request: ExpressionId, reports: mut<Reports>): boolean {
        for (let i = this.first; i < this.end; i += 1) {
            i = this.next(i);
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            const value = row.meaning;
            if (!is<Read>(value) || rows.known.constant(rows.expressions, id) !== null) continue;
            if (rows.known.deferred(rows.expressions, id) !== null) continue;
            const origin = rows.known.reason(rows.expressions, value.local);
            const site = syntax.span(rows.expressions.at(request).node);
            if (origin === null) continue;
            const related = rows.expressions.at(origin).node;
            reports.report(Finding.hinted(issueCONST03, site, syntax.span(related), runningValue));
            return false;
        }
        return true;
    }
}
