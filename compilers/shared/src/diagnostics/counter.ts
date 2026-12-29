import { fits } from "../base/order/range.js";
import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { requestWidth } from "../platform/input.js";
import type { Span } from "../source/span.js";
import { Charge } from "./charge.js";
import { budgetDiagnostics, budgetNodes, type Activity, type Budget } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import { LimitIssue, Usage } from "./refusal.js";

export class Counter {
    private readonly dimension: Budget;
    private readonly ceiling: uint32;
    private consumed: uint32;

    constructor(dimension: Budget, ceiling: uint32) {
        this.dimension = dimension;
        this.ceiling = ceiling;
        this.consumed = 0;
    }

    most(): uint32 {
        return this.ceiling;
    }

    used(): uint32 {
        return this.consumed;
    }

    remaining(): uint32 {
        return this.ceiling - this.consumed;
    }

    rewind(this: mut<Counter>, count: uint32): void {
        if ((!this.dimension.same(budgetNodes) && !this.dimension.same(budgetDiagnostics)) || count > this.consumed) {
            throw new Error("Invalid trial prefix");
        }
        this.consumed = count;
    }

    clear(this: mut<Counter>): void {
        this.consumed = 0;
    }

    // False if the request does not fit. Then nothing is taken.
    take(this: mut<Counter>, request: uint32): boolean {
        if (!fits(this.consumed, request, this.ceiling)) {
            return false;
        }
        this.consumed += request;
        return true;
    }

    usage(): Usage {
        return new Usage(this.dimension, this.consumed, this.ceiling);
    }

    private refuse(request: uint32, site: owned<Charge>): LimitIssue {
        return LimitIssue.budget(this.usage(), requestWidth(request), move(site));
    }

    admit(this: mut<Counter>, request: uint32, site: owned<Charge>): LimitIssue | null {
        return this.take(request) ? null : this.refuse(request, move(site));
    }

    admitDiagnostic(this: mut<Counter>, code: DiagnosticCode, span: Span): LimitIssue | null {
        return this.take(1) ? null : this.refuse(1, Charge.diagnostic(code, span));
    }

    admitAt(this: mut<Counter>, request: uint32, operation: Activity, span: Span): LimitIssue | null {
        return this.take(request) ? null : this.refuse(request, Charge.at(span, operation));
    }

    capacity(request: uint32, site: owned<Charge>): LimitIssue {
        return LimitIssue.capacity(this.usage(), requestWidth(request), move(site));
    }
}
