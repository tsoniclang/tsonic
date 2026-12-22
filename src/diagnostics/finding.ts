import { issueBIND01, issueBIND02, issueBIND03, issueBIND04, issueBODY01, issueBODY05, issueCALL02,
    issueCALL04, issueCALL05, issueENTRY02, issueENTRY04, issueKIND01, issueKIND02, issueKIND03, issueLOOP02,
    issueSIG03, issueSIG04, issueSYN03, issueSYN04, issueSYN05, type AccessCode, type BoundCode,
    type CapabilityCode, type ConstantCode, type DiagnosticCode, type ExternalCode, type LinkCode,
    type LocalCode, type MemberCode, type MismatchCode, type OperatorCode, type ReleaseCode, type ResourceCode,
    type SimpleCode, type SuspensionCode } from "./codes.js";
import type { EvaluationFault, Expectation, Production, TokenKind } from "../platform/vocabulary.js";
import { is, move, Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { Decorator, Difference, Wanted, ExpectedName, FaultReport, Notice, Reference, Unsupported,
    diagnosticCode, type Actual, type Detail, type Expected } from "./detail.js";

class Trace {
    readonly first: Span;
    readonly trail: List<Span>;

    constructor(first: Span, trail: owned<List<Span>>) {
        this.first = first;
        this.trail = move(trail);
    }
}

type Evidence = Span | Trace | null;

function relatedSpan(evidence: Evidence): Span | null {
    if (is<Trace>(evidence)) return evidence.first;
    return evidence;
}

export class Finding {
    readonly span: Span;
    readonly detail: Detail;
    private readonly evidence: Evidence;
    private requests: uint32 | null;

    private constructor(span: Span, detail: Detail, evidence: owned<Evidence>) {
        this.span = span;
        this.detail = detail;
        this.evidence = move(evidence);
        this.requests = null;
    }

    code(): DiagnosticCode { return diagnosticCode(this.detail); }
    related(): Span | null { return relatedSpan(this.evidence); }

    trailCount(): uint32 {
        const evidence: borrow<Evidence> = this.evidence;
        return is<Trace>(evidence) ? rowCount(evidence.trail) : 0;
    }

    trailAt(index: uint32): Span {
        const evidence: borrow<Evidence> = this.evidence;
        if (!is<Trace>(evidence)) throw new Error("Missing related site");
        return rowAt(evidence.trail, index);
    }

    static release(code: ReleaseCode,
        span: Span, related: Span | null): Finding {
        return new Finding(span, new Notice(code.code), related);
    }

    static suspension(code: SuspensionCode, span: Span, related: Span | null): Finding {
        return new Finding(span, new Notice(code.code), related);
    }

    static resource(code: ResourceCode, span: Span, related: Span | null): Finding {
        return new Finding(span, new Notice(code.code), related);
    }

    static external(code: ExternalCode, span: Span, related: Span | null): Finding {
        return new Finding(span, new Notice(code.code), related);
    }

    static selectionCycle(call: Span, dependency: Span, test: Span): Finding {
        let trail = createList<Span>();
        appendRow(trail, test);
        return new Finding(call, new Notice(issueLOOP02), new Trace(dependency, move(trail)));
    }

    static constant(code: ConstantCode, request: Span,
        origin: Span, trail: owned<List<Span>>, fault: EvaluationFault | null): Finding {
        const detail: Detail = fault === null ? new Notice(code.code) : new FaultReport(code.code, fault);
        return new Finding(request, detail, new Trace(origin, move(trail)));
    }

    static simple(code: SimpleCode, span: Span): Finding {
        return new Finding(span, new Notice(code.code), null);
    }

    static token(span: Span, expected: Expectation, actual: TokenKind): Finding {
        return new Finding(span, new Difference(issueSYN03, expected, actual), null);
    }

    static missingBody(span: Span, name: Span): Finding {
        return new Finding(span, new Wanted(issueSYN04, "LBrace"), name);
    }

    static reserved(span: Span, spelling: string): Finding {
        return new Finding(span, new ExpectedName(issueSYN05, "BindingName", spelling), null);
    }

    static unsupported(span: Span, production: Production, actual: TokenKind): Finding {
        return new Finding(span, new Unsupported(production, actual), null);
    }

    static duplicate(span: Span, first: Span): Finding {
        return new Finding(span, new Notice(issueBIND01), first);
    }

    static link(code: LinkCode, span: Span, spelling: string, related: Span | null): Finding {
        return new Finding(span, new Reference(code.code, spelling), related);
    }

    static invalidDecorator(span: Span, spelling: string, related: Span | null): Finding {
        return new Finding(span, new Decorator(spelling), related);
    }

    static missingValue(span: Span, spelling: string): Finding {
        return new Finding(span, new Reference(issueBIND04, spelling), null);
    }

    static missingType(span: Span, spelling: string): Finding {
        return new Finding(span, new Reference(issueBIND02, spelling), null);
    }

    static cyclicAlias(span: Span, definition: Span): Finding {
        return new Finding(span, new Notice(issueBIND03), definition);
    }

    static arity(span: Span, definition: Span | null, expected: uint32, actual: uint32): Finding {
        return new Finding(span, new Difference(issueSIG03, expected, actual), definition);
    }

    static operator(code: OperatorCode, span: Span, origin: Span | null): Finding {
        return new Finding(span, new Notice(code.code), origin);
    }

    static staticArgument(span: Span, binder: Span | null): Finding {
        return new Finding(span, new Notice(issueKIND03), binder);
    }

    static kindBound(span: Span): Finding {
        return new Finding(span, new Notice(issueKIND01), null);
    }

    static kindArgument(span: Span, binder: Span, expected: uint32, actual: uint32): Finding {
        return new Finding(span, new Difference(issueKIND02, expected, actual), binder);
    }

    static notConstructor(span: Span, definition: Span | null): Finding {
        return new Finding(span, new Difference(issueSIG04, "TypeConstructor", "Type"), definition);
    }

    static overloadedEntry(span: Span, first: Span): Finding {
        return new Finding(span, new Notice(issueENTRY04), first);
    }

    static entryResult(span: Span, actual: Actual): Finding {
        return new Finding(span, new Difference(issueENTRY02, "Void", actual), null);
    }

    static unselected(span: Span, declaration: Span | null): Finding {
        return new Finding(span, new Wanted(issueBODY05, "Callable"), declaration);
    }

    static callArity(span: Span, origin: Span | null, expected: uint32, actual: uint32): Finding {
        return new Finding(span, new Difference(issueCALL02, expected, actual), origin);
    }

    static capability(code: CapabilityCode, site: Span, related: Span | null): Finding {
        return new Finding(site, new Notice(code.code), related);
    }

    static access(code: AccessCode, site: Span, related: Span | null): Finding {
        return new Finding(site, new Notice(code.code), related);
    }

    static local(code: LocalCode, site: Span, origin: Span): Finding {
        return new Finding(site, new Notice(code.code), origin);
    }

    static member(code: MemberCode,
        site: Span, related: Span | null): Finding {
        return new Finding(site, new Notice(code.code), related);
    }

    static notConstructible(span: Span, origin: Span | null, spelling: string): Finding {
        return new Finding(span, new ExpectedName(issueCALL05, "Constructor", spelling), origin);
    }

    static ambiguousCall(span: Span, declaration: Span): Finding {
        return new Finding(span, new Notice(issueCALL04), declaration);
    }

    static bound(code: BoundCode, count: Span, operand: Span, limit: uint32, actual: uint32): Finding {
        return new Finding(count, new Difference(code.code, limit, actual), operand);
    }

    requestPosition(): uint32 | null { return this.requests; }

    attach(this: mut<Finding>, position: uint32): void {
        if (this.requests !== null) throw new Error("Repeated specialization chain");
        this.requests = position;
    }

    static mismatch(code: MismatchCode, span: Span, origin: Span | null,
        expected: Expected, actual: Actual): Finding {
        return new Finding(span, new Difference(code.code, expected, actual), origin);
    }

    static fallthrough(span: Span, result: Span, expected: Expected): Finding {
        return new Finding(span, new Difference(issueBODY01, expected, "Fallthrough"), result);
    }
}
