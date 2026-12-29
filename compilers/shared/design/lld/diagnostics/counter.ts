/** [lld]
 * Data and work: Ceiling, consumed count and checked debit
 * Excludes: deciding what to charge
 */

import { design } from "../design.js";
import { type mut, type owned, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import { Charge } from "./charge.js";
import { type Activity, type Budget } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import { LimitIssue, Usage } from "./refusal.js";

export class Counter {
    constructor(dimension: Budget, ceiling: uint32) {
        design();
    }

    most(): uint32 {
        design();
    }

    used(): uint32 {
        design();
    }

    remaining(): uint32 {
        design();
    }

    rewind(this: mut<Counter>, count: uint32): void {
        design();
    }

    clear(this: mut<Counter>): void {
        design();
    }

    take(this: mut<Counter>, request: uint32): boolean {
        design();
    }

    usage(): Usage {
        design();
    }

    admit(this: mut<Counter>, request: uint32, site: owned<Charge>): LimitIssue | null {
        design();
    }

    admitDiagnostic(this: mut<Counter>, code: DiagnosticCode, span: Span): LimitIssue | null {
        design();
    }

    admitAt(this: mut<Counter>, request: uint32, operation: Activity, span: Span): LimitIssue | null {
        design();
    }

    capacity(request: uint32, site: owned<Charge>): LimitIssue {
        design();
    }
}
