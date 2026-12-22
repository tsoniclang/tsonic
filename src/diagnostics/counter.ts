import { fits } from "../base/range.js";
import { move, Error, invalidRange, isUint32, type mut, type owned, type uint32 } from "../platform/core.js";
import { requestWidth } from "../platform/input.js";
import type { Span } from "../source/span.js";
import { Charge } from "./charge.js";
import { budgetDiagnostics, budgetNodes, type Activity, type Budget } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import { LimitIssue, Usage } from "./refusal.js";
import type { EvaluationSite, EvaluationTrail } from "./trail.js";

export class Counter {
    private readonly dimension: Budget;
    private readonly ceiling: uint32;
    private consumed: uint32;

    constructor(dimension: Budget, ceiling: uint32) {
        if (!isUint32(ceiling)) invalidRange("Invalid counter ceiling");
        this.dimension = dimension;
        this.ceiling = ceiling;
        this.consumed = 0;
    }

    used(): uint32 {
        return this.consumed;
    }

    remaining(): uint32 {
        return this.ceiling - this.consumed;
    }

    rewind(this: mut<Counter>, count: uint32): void {
        if ((!this.dimension.same(budgetNodes) && !this.dimension.same(budgetDiagnostics))
            || !isUint32(count) || count > this.consumed) throw new Error("Invalid trial prefix");
        this.consumed = count;
    }

    // False if the request does not fit. Then nothing is taken.
    take(this: mut<Counter>, request: uint32): boolean {
        if (!isUint32(request)) invalidRange("Invalid counter request");
        if (!fits(this.consumed, request, this.ceiling)) return false;
        this.consumed += request;
        return true;
    }

    usage(): Usage { return new Usage(this.dimension, this.consumed, this.ceiling); }

    private refuse(request: uint32, site: owned<Charge>): LimitIssue {
        return LimitIssue.budget(this.usage(), requestWidth(request), move(site));
    }

    admit(this: mut<Counter>, request: uint32, site: owned<Charge>): LimitIssue | null {
        return this.take(request) ? null : this.refuse(request, move(site));
    }

    admitEvaluation(this: mut<Counter>, request: uint32, site: EvaluationSite, trail: mut<EvaluationTrail>): LimitIssue | null {
        return this.take(request) ? null : this.refuse(request, trail.refuse(site));
    }

    admitDiagnostic(this: mut<Counter>, code: DiagnosticCode, span: Span): LimitIssue | null {
        return this.take(1) ? null : this.refuse(1, Charge.diagnostic(code, span));
    }

    admitAt(this: mut<Counter>, request: uint32, operation: Activity, span: Span): LimitIssue | null {
        return this.take(request) ? null : this.refuse(request, Charge.at(span, operation));
    }

    capacity(request: uint32, site: owned<Charge>): LimitIssue {
        if (!isUint32(request)) invalidRange("Invalid counter request");
        return LimitIssue.capacity(this.usage(), requestWidth(request), move(site));
    }
}
