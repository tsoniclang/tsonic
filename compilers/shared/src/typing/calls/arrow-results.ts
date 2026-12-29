import { issueCALL06 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Attempt } from "../context/attempt.js";
import type { TypedRows } from "../rows/body.js";
import type { ArrowSite } from "../closures/captures.js";
import type { Context } from "../context/context.js";
import type { Inference } from "../inference/inference.js";

// An argument of a generic call that is an arrow without a written result.
class OpenArrow implements ImplicitlyCopyable {
    readonly site: ArrowSite;
    readonly pattern: TypeId;
    readonly argument: NodeId;

    constructor(site: ArrowSite, pattern: TypeId, argument: NodeId) {
        this.site = site;
        this.pattern = pattern;
        this.argument = argument;
    }
}

// What a body gives, and the part of the parameter that it says.
class Evidence implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    readonly type: TypeId;
    readonly argument: NodeId;

    constructor(pattern: TypeId, type: TypeId, argument: NodeId) {
        this.pattern = pattern;
        this.type = type;
        this.argument = argument;
    }
}

export class ArrowResults {
    private waiting: List<OpenArrow>;

    constructor() {
        this.waiting = createList<OpenArrow>();
    }

    add(this: mut<ArrowResults>, site: ArrowSite, pattern: TypeId, argument: NodeId): void {
        appendRow(this.waiting, new OpenArrow(site, pattern, argument));
    }

    // The arrows of a round do not see each other. False after a finding.
    private round(
        this: mut<ArrowResults>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        solution: Inference,
        found: mut<List<Evidence>>,
        reports: mut<Reports>,
    ): boolean {
        let rest = createList<OpenArrow>();
        let sound = true;
        for (let i: uint32 = 0; i < rowCount(this.waiting); i += 1) {
            const arrow: OpenArrow = rowAt(this.waiting, i);
            const trial = new Attempt(context, rows, reports);
            const ready = solution.ready(context, arrow.pattern, arrow.site.arrow, arrow.argument, reports);
            trial.discard(context, rows, reports);
            if (reports.stopped()) {
                return false;
            }
            if (ready === null) {
                appendRow(rest, arrow);
                continue;
            }
            const body = arrow.site.given(context, rows, ready.body, reports);
            if (reports.stopped()) {
                return false;
            }
            if (body !== null && body.claims) {
                context.trials.needsClaim = true;
            }
            if (body === null) {
                sound = false;
            } else if (body.claims && !solution.call.claims) {
                // The choice with claims comes after this one.
                context.trials.withheld = true;
                sound = false;
            } else if (body.type !== null) {
                appendRow(found, new Evidence(ready.pattern, body.type, arrow.argument));
            }
        }
        this.waiting = move(rest);
        return sound;
    }

    // Rounds until no arrow is ready. False after a finding.
    solve(
        this: mut<ArrowResults>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        solution: mut<Inference>,
        reports: mut<Reports>,
    ): boolean {
        while (rowCount(this.waiting) !== 0) {
            let found = createList<Evidence>();
            if (!this.round(context, rows, solution, found, reports)) {
                return false;
            }
            if (rowCount(found) === 0) {
                return true;
            }
            for (let i: uint32 = 0; i < rowCount(found); i += 1) {
                const body = rowAt(found, i);
                const other = solution.give(context, body.pattern, body.type, body.argument, reports);
                if (reports.stopped()) {
                    return false;
                }
                if (other === null) {
                    continue;
                }
                const syntax = context.bindings.syntax();
                reports.report(Finding.plain(issueCALL06, syntax.span(body.argument), syntax.span(other)));
                return false;
            }
            solution.settle(context, reports);
        }
        return !reports.stopped();
    }
}
