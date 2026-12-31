/** [lld]
 * Data and work: `Finding(span, detail, evidence, requests)` and constructors per shape
 * Excludes: formatting text
 */

import { design } from "../design.js";
import { type mut, type owned, type uint32 } from "../platform/core.js";
import type { Application } from "./made.js";
import { type List } from "../platform/list.js";
import type { EvaluationFault, Production } from "../platform/vocabulary.js";
import type { Span } from "../source/span.js";
import {
    Advice,
    Difference,
    Wanted,
    ExpectedName,
    Missing,
    Reference,
    Unavailable,
    type Actual,
    type Code,
    type Detail,
    type DiagnosticCode,
    type Expected,
} from "./detail.js";

class RelatedTrail {
    readonly first: Span;
    readonly trail: List<Span>;

    constructor(first: Span, trail: owned<List<Span>>) {
        design();
    }
}

type Related = Span | RelatedTrail | null;

export class Finding {
    readonly span: Span;
    site: Span;
    readonly detail: Detail;
    /** [lld] Ordered applications at the use of the failed check, separate from related declaration sites. */
    applications: List<Application> | null;

    private constructor(span: Span, detail: owned<Detail>, evidence: owned<Related>) {
        design();
    }

    code(): DiagnosticCode {
        design();
    }
    related(): Span | null {
        design();
    }

    shown(this: owned<Finding>, site: Span): Finding {
        design();
    }

    trailCount(): uint32 {
        design();
    }

    trailAt(index: uint32): Span {
        design();
    }

    static plain(code: DiagnosticCode, span: Span, related: Span | null): Finding {
        design();
    }

    static unavailable(code: Code<Unavailable>, span: Span, spelling: string, reason: string | null): Finding {
        design();
    }

    static ambiguous(span: Span, spelling: string, reason: string | null, related: Span | null): Finding {
        design();
    }

    static named(code: Code<Reference>, span: Span, spelling: string, related: Span | null): Finding {
        design();
    }

    static explainedName(
        code: Code<Reference>,
        span: Span,
        spelling: string,
        reason: string,
        related: Span | null,
    ): Finding {
        design();
    }

    static expectedName(
        code: Code<ExpectedName>,
        span: Span,
        related: Span | null,
        expected: Expected,
        spelling: string,
    ): Finding {
        design();
    }

    static expected(code: Code<Wanted>, span: Span, related: Span | null, expected: Expected): Finding {
        design();
    }

    static difference(
        code: Code<Difference>,
        span: Span,
        related: Span | null,
        expected: owned<Expected>,
        actual: owned<Actual>,
    ): Finding {
        design();
    }

    static advised(advice: Advice, span: Span, related: Span | null): Finding {
        design();
    }

    static thread(span: Span, related: Span | null, operation: string): Finding {
        design();
    }

    static hinted(code: DiagnosticCode, span: Span, related: Span | null, reason: string | null): Finding {
        design();
    }

    static invalidDecorator(span: Span, spelling: string, related: Span | null): Finding {
        design();
    }

    static unsupported(span: Span, production: Production, actual: Actual, reason: string | null): Finding {
        design();
    }

    static missing(member: Missing, span: Span, related: Span | null): Finding {
        design();
    }

    static traced(code: DiagnosticCode, span: Span, first: Span, trail: owned<List<Span>>): Finding {
        design();
    }

    static compared(detail: Difference | Advice, span: Span, first: Span, trail: owned<List<Span>>): Finding {
        design();
    }

    static explained(detail: Unavailable, span: Span, first: Span, trail: owned<List<Span>>): Finding {
        design();
    }

    static fault(span: Span, first: Span, trail: owned<List<Span>>, fault: EvaluationFault, text: string): Finding {
        design();
    }

    requestPosition(): uint32 | null {
        design();
    }

    attach(this: mut<Finding>, position: uint32): void {
        design();
    }
}
