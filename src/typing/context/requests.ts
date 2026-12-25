import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { issueCONST03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type Kind, kindCallable, kindSlice } from "../../types/domains/domains.js";
import { Selected } from "../rows/targets.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId, Read, Required } from "../rows/expressions.js";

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

    eligible(syntax: Syntax, rows: TypedRows, request: ExpressionId, result: Kind, reports: mut<Reports>): boolean {
        const site = syntax.span(rows.expressions.at(request).node);
        if (result.same(kindSlice) || result.same(kindCallable)) {
            reports.report(Finding.plain(issueCONST03, site, null));
            return false;
        }
        for (let i = this.first; i < this.end; i += 1) {
            i = this.next(i);
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            const value = row.meaning;
            if (!is<Read>(value) || rows.known.constant(rows.expressions, id) !== null) continue;
            if (rows.known.deferred(rows.expressions, id) !== null) continue;
            const origin = rows.known.reason(rows.expressions, value.local);
            // The initializer of a captured function alias belongs to the enclosing body.
            if (origin === null && !is<Selected>(rows.known.localBody(rows.expressions, value.local))) continue;
            const related = origin === null ? row.node : rows.expressions.at(origin).node;
            reports.report(Finding.hinted(issueCONST03, site, syntax.span(related), runningValue));
            return false;
        }
        return true;
    }
}

// The rows that the value of a request needs, with a 1 for each: its operand, and what this reads through the name of another
// request or of a module constant. Such a name is declared before it is read.
export function operandRows(rows: TypedRows, request: ExpressionId): Uint32Vector {
    let needed = zeros(request.position + 1);
    mark(needed, rows, request);
    for (let i = request.position; i > 0; i -= 1) {
        if (needed.at(i - 1) === 0) continue;
        const source = rows.known.deferred(rows.expressions, rows.expressionAt(i - 1));
        if (source !== null) mark(needed, rows, source);
    }
    return move(needed);
}

function mark(needed: mut<Uint32Vector>, rows: TypedRows, request: ExpressionId): void {
    const form = rows.expressions.at(request).meaning;
    const first = is<Required>(form) ? form.first : request.position;
    for (let i = first; i <= request.position; i += 1) needed.replace(i, 1);
}
