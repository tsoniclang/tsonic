import { move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { Charge } from "./charge.js";
import { chargeConstant } from "./charges.js";

export class EvaluationSite implements ImplicitlyCopyable {
    readonly span: Span;
    readonly depth: uint32;

    constructor(span: Span, depth: uint32) {
        this.span = span;
        this.depth = depth;
    }
}

export class TrailMark implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
}

export class EvaluationTrail {
    private frames: List<List<Span> | null>;

    constructor() {
        this.frames = createList<List<Span> | null>();
        appendRow<List<Span> | null>(this.frames, null);
    }

    suspend(this: mut<EvaluationTrail>): TrailMark {
        const mark = new TrailMark(rowCount(this.frames));
        appendRow<List<Span> | null>(this.frames, null);
        return mark;
    }

    resume(this: mut<EvaluationTrail>, mark: TrailMark): void {
        if (mark.position === 0 || mark.position !== rowCount(this.frames) - 1) throw new Error("Crossed request trail");
        popRow(this.frames);
    }

    // A child may overwrite only the suffix of its active request.
    induced(this: mut<EvaluationTrail>, span: Span, parent: EvaluationSite): EvaluationSite {
        const active = rowCount(this.frames) - 1;
        if (rowAt(this.frames, active) === null) replaceRow<List<Span> | null>(this.frames, active, createList<Span>());
        let rows: mut<List<Span> | null> = editRow(this.frames, active);
        if (rows === null) throw new Error("Missing active trail");
        if (parent.depth === rowCount(rows)) appendRow(rows, parent.span);
        else replaceRow(rows, parent.depth, parent.span);
        return new EvaluationSite(span, parent.depth + 1);
    }

    refuse(this: mut<EvaluationTrail>, site: EvaluationSite): Charge {
        if (site.depth === 0) return Charge.at(site.span, chargeConstant.semantic);
        const active = rowCount(this.frames) - 1;
        const rows = exchangeRow<List<Span> | null>(this.frames, active, null);
        if (rows === null || rowCount(rows) < site.depth) throw new Error("Incomplete evaluation trail");
        return Charge.evaluation(site.span, move(rows), site.depth);
    }
}
