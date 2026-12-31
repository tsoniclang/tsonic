// A finding records one primary span, its detail, and related spans in reporting order.
import { is, move, Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { EvaluationFault, Production } from "../platform/vocabulary.js";
import type { Application } from "./made.js";
import type { Span } from "../source/span.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import { issueBIND05, issueCONST04, issueLINK02, issueSEND01, issueSYN06 } from "./codes.js";
import {
    Advice,
    Decorator,
    Difference,
    Wanted,
    ExpectedName,
    FaultReport,
    Missing,
    Reference,
    Unavailable,
    Unsupported,
    diagnosticCode,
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
        this.first = first;
        this.trail = move(trail);
    }
}

type Related = Span | RelatedTrail | null;

function relatedSpan(evidence: Related): Span | null {
    if (is<RelatedTrail>(evidence)) {
        return evidence.first;
    }
    return evidence;
}

export class Finding {
    // Where the check has found it.
    readonly span: Span;
    // Where it is reported. For a place in a text this is the `code`.
    site: Span;
    readonly detail: Detail;
    private readonly evidence: Related;
    private requests: uint32 | null;
    applications: List<Application> | null;

    private constructor(span: Span, detail: owned<Detail>, evidence: owned<Related>) {
        this.span = span;
        this.site = span;
        this.detail = move(detail);
        this.evidence = move(evidence);
        this.requests = null;
        this.applications = null;
    }

    code(): DiagnosticCode {
        return diagnosticCode(this.detail);
    }
    related(): Span | null {
        return relatedSpan(this.evidence);
    }

    // With the place of the report, and without a related place in the source of the language.
    shown(this: owned<Finding>, site: Span): Finding {
        const place = this.related();
        let result = place !== null && place.key().language() ? new Finding(this.span, this.detail, null) : move(this);
        result.site = site;
        return move(result);
    }

    trailCount(): uint32 {
        const evidence: borrow<Related> = this.evidence;
        return is<RelatedTrail>(evidence) ? rowCount(evidence.trail) : 0;
    }

    trailAt(index: uint32): Span {
        const evidence: borrow<Related> = this.evidence;
        if (!is<RelatedTrail>(evidence)) {
            throw new Error("Missing related site");
        }
        return rowAt(evidence.trail, index);
    }

    static plain(code: DiagnosticCode, span: Span, related: Span | null): Finding {
        return new Finding(span, code, related);
    }

    static unavailable(code: Code<Unavailable>, span: Span, spelling: string, reason: string | null): Finding {
        return new Finding(span, new Unavailable(code.diagnostic, spelling, reason), null);
    }

    // Several modules could be meant. `reason` comes from the caller that knows them.
    static ambiguous(span: Span, spelling: string, reason: string | null, related: Span | null): Finding {
        return new Finding(span, new Unavailable(issueLINK02.diagnostic, spelling, reason), related);
    }

    static named(code: Code<Reference>, span: Span, spelling: string, related: Span | null): Finding {
        return new Finding(span, new Reference(code.diagnostic, spelling), related);
    }

    static explainedName(
        code: Code<Reference>,
        span: Span,
        spelling: string,
        reason: string,
        related: Span | null,
    ): Finding {
        return new Finding(span, new Unavailable(code.diagnostic, spelling, reason), related);
    }

    static expectedName(
        code: Code<ExpectedName>,
        span: Span,
        related: Span | null,
        expected: Expected,
        spelling: string,
    ): Finding {
        return new Finding(span, new ExpectedName(code.diagnostic, expected, spelling), related);
    }

    static expected(code: Code<Wanted>, span: Span, related: Span | null, expected: Expected): Finding {
        return new Finding(span, new Wanted(code.diagnostic, expected), related);
    }

    static difference(
        code: Code<Difference>,
        span: Span,
        related: Span | null,
        expected: owned<Expected>,
        actual: owned<Actual>,
    ): Finding {
        return new Finding(span, new Difference(code.diagnostic, move(expected), move(actual)), related);
    }

    static advised(advice: Advice, span: Span, related: Span | null): Finding {
        return new Finding(span, advice, related);
    }

    static thread(span: Span, related: Span | null, operation: string): Finding {
        let hint = createText();
        appendText(hint, "The thread restriction comes from ");
        appendText(hint, operation);
        appendText(hint, ".");
        return Finding.hinted(issueSEND01, span, related, finishText(hint));
    }

    // With what to write instead, if that is known.
    static hinted(code: DiagnosticCode, span: Span, related: Span | null, reason: string | null): Finding {
        return reason === null
            ? new Finding(span, code, related)
            : new Finding(span, new Advice(code, null, null, reason), related);
    }

    static invalidDecorator(span: Span, spelling: string, related: Span | null): Finding {
        return new Finding(span, new Decorator(issueBIND05.diagnostic, spelling), related);
    }

    static unsupported(span: Span, production: Production, actual: Actual, reason: string | null): Finding {
        return new Finding(span, new Unsupported(issueSYN06.diagnostic, production, actual, reason), null);
    }

    static missing(member: Missing, span: Span, related: Span | null): Finding {
        return new Finding(span, member, related);
    }

    static traced(code: DiagnosticCode, span: Span, first: Span, trail: owned<List<Span>>): Finding {
        return new Finding(span, code, new RelatedTrail(first, move(trail)));
    }

    // A type or a value that does not fit, with the places that it comes from.
    static compared(detail: Difference | Advice, span: Span, first: Span, trail: owned<List<Span>>): Finding {
        return new Finding(span, detail, new RelatedTrail(first, move(trail)));
    }

    static explained(detail: Unavailable, span: Span, first: Span, trail: owned<List<Span>>): Finding {
        return new Finding(span, detail, new RelatedTrail(first, move(trail)));
    }

    static fault(span: Span, first: Span, trail: owned<List<Span>>, fault: EvaluationFault, text: string): Finding {
        return new Finding(
            span,
            new FaultReport(issueCONST04.diagnostic, fault, text),
            new RelatedTrail(first, move(trail)),
        );
    }

    requestPosition(): uint32 | null {
        return this.requests;
    }

    attach(this: mut<Finding>, position: uint32): void {
        if (this.requests !== null) {
            throw new Error("Repeated specialization chain");
        }
        this.requests = position;
    }
}
