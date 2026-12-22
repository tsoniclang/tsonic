import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { EvaluationFault, ActualText, ExpectedText } from "../platform/vocabulary.js";
import { budgetDepth, budgetDiagnostics, budgetEvaluationBytes, budgetEvaluationFrames, budgetEvaluationSteps,
    budgetInstances, budgetNodes, chargeFunction, chargeSpecialization, type SemanticCharge, type SyntaxCharge } from "./charges.js";
import { issueBIND01, issueBIND02, issueBIND03, issueBIND04, issueBIND05, issueBODY01, issueBODY05, issueCALL02,
    issueCALL04, issueCALL05, issueENTRY02, issueENTRY04, issueKIND01, issueKIND02, issueKIND03, issueLOOP02,
    issueSIG03, issueSIG04, issueSYN03, issueSYN04, issueSYN05, issueSYN06, type AccessCode, type BoundCode,
    type CapabilityCode, type ConstantCode, type DiagnosticCode, type ExternalCode, type LexicalCode, type LinkCode,
    type LocalCode, type MemberCode, type MismatchCode, type OperatorCode, type ReleaseCode, type ResourceCode,
    type SimpleCode, type SuspensionCode } from "./codes.js";
import { type Kind } from "./type-kinds.js";
import { faultBounds, faultConversionRange, faultOverflow, faultShiftRange, faultThrow, faultZeroDivisor, type Fault } from "./operators.js";
import { typeName } from "./type-names.js";
import { move, Error, invalidRange, type borrow, type int32, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Charge, codeName, Counter, type EvaluationSite, EvaluationTrail, type TrailMark, LimitIssue,
    type SourceCode } from "./limits.js";
import { OrderedPositions } from "./order.js";
import type { ModuleKey, ProjectLimits, UnitSource } from "./project.js";
import type { LineLookup } from "./source.js";
import { readSpan, type Span } from "./span.js";
import type { Expectation, Production, TokenKind } from "./token.js";

function faultName(fault: Fault): EvaluationFault {
    if (fault.same(faultOverflow)) return "Overflow";
    if (fault.same(faultZeroDivisor)) return "ZeroDivisor";
    if (fault.same(faultShiftRange)) return "ShiftRange";
    if (fault.same(faultConversionRange)) return "ConversionRange";
    if (fault.same(faultBounds)) return "Bounds";
    if (fault.same(faultThrow)) return "Throw";
    throw new Error("Unknown evaluation fault");
}

export type Actual = ActualText | uint32;
export type Expected = ExpectedText | uint32;

export class Finding {
    readonly code: DiagnosticCode;
    readonly span: Span;
    readonly related: Span | null;
    readonly trail: List<Span> | null;
    private requests: uint32 | null;
    readonly expected: Expected | null;
    readonly actual: Actual | null;
    readonly production: Production | null;
    readonly spelling: string | null;

    private constructor(code: DiagnosticCode, span: Span, related: Span | null, expected: Expected | null,
        actual: Actual | null, production: Production | null, spelling: string | null, trail: owned<List<Span> | null>) {
        this.requests = null;
        this.code = code;
        this.span = span;
        this.related = related;
        this.trail = move(trail);
        this.expected = expected;
        this.actual = actual;
        this.production = production;
        this.spelling = spelling;
    }

    static release(code: ReleaseCode,
        span: Span, related: Span | null): Finding {
        return new Finding(code.release, span, related, null, null, null, null, null);
    }

    static suspension(code: SuspensionCode, span: Span, related: Span | null): Finding {
        return new Finding(code.suspension, span, related, null, null, null, null, null);
    }

    static resource(code: ResourceCode, span: Span, related: Span | null): Finding {
        return new Finding(code.resource, span, related, null, null, null, null, null);
    }

    static external(code: ExternalCode, span: Span, related: Span | null): Finding {
        return new Finding(code.external, span, related, null, null, null, null, null);
    }

    static selectionCycle(call: Span, dependency: Span, test: Span): Finding {
        let trail = createList<Span>();
        appendRow(trail, test);
        return new Finding(issueLOOP02, call, dependency, null, null, null, null, move(trail));
    }

    static constant(code: ConstantCode, request: Span,
        origin: Span, trail: owned<List<Span>>, fault: Fault | null): Finding {
        return new Finding(code.constant, request, origin, null, fault === null ? null : faultName(fault), null, null, move(trail));
    }

    static simple(code: SimpleCode, span: Span): Finding {
        return new Finding(code.simple, span, null, null, null, null, null, null);
    }

    static token(span: Span, expected: Expectation, actual: TokenKind): Finding {
        return new Finding(issueSYN03, span, null, expected, actual, null, null, null);
    }

    static missingBody(span: Span, name: Span): Finding {
        return new Finding(issueSYN04, span, name, "LBrace", null, null, null, null);
    }

    static reserved(span: Span, spelling: string): Finding {
        return new Finding(issueSYN05, span, null, "BindingName", null, null, spelling, null);
    }

    static unsupported(span: Span, production: Production, actual: TokenKind): Finding {
        return new Finding(issueSYN06, span, null, null, actual, production, null, null);
    }

    static duplicate(span: Span, first: Span): Finding {
        return new Finding(issueBIND01, span, first, null, null, null, null, null);
    }

    static link(code: LinkCode, span: Span, spelling: string, related: Span | null): Finding {
        return new Finding(code.link, span, related, null, null, null, spelling, null);
    }

    static invalidDecorator(span: Span, spelling: string, related: Span | null): Finding {
        return new Finding(issueBIND05, span, related, null, null, "Decorator", spelling, null);
    }

    static missingValue(span: Span, spelling: string): Finding {
        return new Finding(issueBIND04, span, null, null, null, null, spelling, null);
    }

    static missingType(span: Span, spelling: string): Finding {
        return new Finding(issueBIND02, span, null, null, null, null, spelling, null);
    }

    static cyclicAlias(span: Span, definition: Span): Finding {
        return new Finding(issueBIND03, span, definition, null, null, null, null, null);
    }

    static arity(span: Span, definition: Span | null, expected: uint32, actual: uint32): Finding {
        return new Finding(issueSIG03, span, definition, expected, actual, null, null, null);
    }

    static operator(code: OperatorCode, span: Span, origin: Span | null): Finding {
        return new Finding(code.operator, span, origin, null, null, null, null, null);
    }

    static staticArgument(span: Span, binder: Span | null): Finding {
        return new Finding(issueKIND03, span, binder, null, null, null, null, null);
    }

    static kindBound(span: Span): Finding {
        return new Finding(issueKIND01, span, null, null, null, null, null, null);
    }

    static kindArgument(span: Span, binder: Span, expected: uint32, actual: uint32): Finding {
        return new Finding(issueKIND02, span, binder, expected, actual, null, null, null);
    }

    static notConstructor(span: Span, definition: Span | null): Finding {
        return new Finding(issueSIG04, span, definition, "TypeConstructor", "Type", null, null, null);
    }

    static overloadedEntry(span: Span, first: Span): Finding {
        return new Finding(issueENTRY04, span, first, null, null, null, null, null);
    }

    static entryResult(span: Span, actual: Kind): Finding {
        return new Finding(issueENTRY02, span, null, "Void", typeName(actual), null, null, null);
    }

    static unselected(span: Span, declaration: Span | null): Finding {
        return new Finding(issueBODY05, span, declaration, "Callable", null, null, null, null);
    }

    static callArity(span: Span, origin: Span | null, expected: uint32, actual: uint32): Finding {
        return new Finding(issueCALL02, span, origin, expected, actual, null, null, null);
    }

    static capability(code: CapabilityCode, site: Span, related: Span | null): Finding {
        return new Finding(code.capability, site, related, null, null, null, null, null);
    }

    static access(code: AccessCode, site: Span, related: Span | null): Finding {
        return new Finding(code.access, site, related, null, null, null, null, null);
    }

    static local(code: LocalCode, site: Span, origin: Span): Finding {
        return new Finding(code.local, site, origin, null, null, null, null, null);
    }

    static member(code: MemberCode,
        site: Span, related: Span | null): Finding {
        return new Finding(code.member, site, related, null, null, null, null, null);
    }

    static notConstructible(span: Span, origin: Span | null, spelling: string): Finding {
        return new Finding(issueCALL05, span, origin, "Constructor", null, null, spelling, null);
    }

    static ambiguousCall(span: Span, declaration: Span): Finding {
        return new Finding(issueCALL04, span, declaration, null, null, null, null, null);
    }

    static bound(code: BoundCode, count: Span, operand: Span, limit: uint32, actual: uint32): Finding {
        return new Finding(code.bound, count, operand, limit, actual, null, null, null);
    }

    trailCount(): uint32 { return this.trail === null ? 0 : rowCount(this.trail); }

    requestPosition(): uint32 | null { return this.requests; }

    attach(this: mut<Finding>, position: uint32): void {
        if (this.requests !== null) throw new Error("Repeated specialization chain");
        this.requests = position;
    }

    static mismatch(code: MismatchCode, span: Span, origin: Span | null,
        expected: Expected, actual: Actual): Finding {
        return new Finding(code.mismatch, span, origin, expected, actual, null, null, null);
    }

    static fallthrough(span: Span, result: Span, expected: Kind): Finding {
        return new Finding(issueBODY01, span, result, typeName(expected), "Fallthrough", null, null, null);
    }
}

class LocationFields {
    readonly path: string;
    readonly span: Span;
    readonly line: uint32;
    readonly column: uint32;

    constructor(span: Span, unit: UnitSource, point: LineLookup) {
        const line = point.ordinal();
        const column = point.column();
        if (span.key().compare(unit.key()) !== 0 || line === null || column === null || !span.within(unit.text().length)) {
            throw new Error("Location outside scanned text");
        }
        this.path = unit.diagnosticPath();
        this.span = span;
        this.line = line;
        this.column = column;
    }
}

export class Location {
    private readonly slot: PrivateRecord<LocationFields>;

    constructor(span: Span, unit: UnitSource, point: LineLookup) {
        this.slot = storeRecord("Location", new LocationFields(span, unit, point));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    key(): ModuleKey { return readRecord(this, this.slot, "Location").span.key(); }
    diagnosticPath(): string { return readRecord(this, this.slot, "Location").path; }
    span(): Span { return readSpan(readRecord(this, this.slot, "Location").span); }
    line(): uint32 { return readRecord(this, this.slot, "Location").line; }
    column(): uint32 { return readRecord(this, this.slot, "Location").column; }
}

export interface SourceIndex {
    location(span: Span): Location;
}

class RelatedSitesFields {
    readonly items: List<Location> | null;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        const trail: borrow<List<Span> | null> = finding.trail;
        if (finding.related === null && finding.trailCount() === 0 && requests === null) {
            this.items = null;
        } else {
            let items = createList<Location>();
            if (finding.related !== null) appendRow(items, lines.location(finding.related));
            if (trail !== null) {
                for (let index: uint32 = 0; index < rowCount(trail); index += 1) {
                    appendRow(items, lines.location(rowAt(trail, index)));
                }
            }
            if (requests !== null) {
                const first: uint32 = finding.related !== null && compareSpans(finding.related, rowAt(requests, 0)) === 0 ? 1 : 0;
                for (let slot: uint32 = first; slot < rowCount(requests); slot += 1) {
                    appendRow(items, lines.location(rowAt(requests, slot)));
                }
            }
            this.items = move(items);
        }
    }
}

export class RelatedSites {
    private readonly slot: PrivateRecord<RelatedSitesFields>;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.slot = storeRecord("RelatedSites", new RelatedSitesFields(finding, lines, requests));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 {
        const view = readRecord(this, this.slot, "RelatedSites");
        return view.items === null ? 0 : rowCount(view.items);
    }

    at(position: owned<uint32>): borrow<Location> {
        const view = readRecord(this, this.slot, "RelatedSites");
        if (view.items === null) invalidRange("Invalid related site");
        return rowAt(view.items, position);
    }
}

class DiagnosticFields {
    readonly code: SourceCode;
    readonly expected: Expected | null;
    readonly actual: Actual | null;
    readonly production: Production | null;
    readonly spelling: string | null;
    readonly primary: Location;
    readonly related: RelatedSites;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.code = codeName(finding.code);
        this.expected = finding.expected;
        this.actual = finding.actual;
        this.production = finding.production;
        this.spelling = finding.spelling;
        this.primary = lines.location(finding.span);
        this.related = new RelatedSites(finding, lines, requests);
    }
}

export class Diagnostic {
    private readonly slot: PrivateRecord<DiagnosticFields>;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.slot = storeRecord("Diagnostic", new DiagnosticFields(finding, lines, requests));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    code(): SourceCode { return readRecord(this, this.slot, "Diagnostic").code; }
    key(): ModuleKey { return readRecord(this, this.slot, "Diagnostic").primary.key(); }
    diagnosticPath(): string { return readRecord(this, this.slot, "Diagnostic").primary.diagnosticPath(); }
    span(): Span { return readRecord(this, this.slot, "Diagnostic").primary.span(); }
    line(): uint32 { return readRecord(this, this.slot, "Diagnostic").primary.line(); }
    column(): uint32 { return readRecord(this, this.slot, "Diagnostic").primary.column(); }
    related(): borrow<RelatedSites> { return readRecord(this, this.slot, "Diagnostic").related; }
    expected(): Expected | null { return readRecord(this, this.slot, "Diagnostic").expected; }
    actual(): Actual | null { return readRecord(this, this.slot, "Diagnostic").actual; }
    production(): Production | null { return readRecord(this, this.slot, "Diagnostic").production; }
    spelling(): string | null { return readRecord(this, this.slot, "Diagnostic").spelling; }
}

export class Diagnostics {
    private readonly slot: PrivateRecord<List<Diagnostic>>;

    constructor(items: owned<List<Diagnostic>>) {
        this.slot = storeRecord("Diagnostics", move(items));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 { return rowCount(readRecord(this, this.slot, "Diagnostics")); }
    at(position: owned<uint32>): borrow<Diagnostic> {
        return rowAt(readRecord(this, this.slot, "Diagnostics"), position);
    }
}

function compareSpans(first: Span, second: Span): int32 {
    const order = first.key().compare(second.key());
    if (order !== 0) return order;
    if (first.start() !== second.start()) return first.start() < second.start() ? -1 : 1;
    if (first.end() === second.end()) return 0;
    return first.end() < second.end() ? -1 : 1;
}

function compareFindings(first: Finding, second: Finding): int32 {
    const primary = compareSpans(first.span, second.span);
    if (primary !== 0) return primary;
    if (first.code.rank !== second.code.rank) return first.code.rank < second.code.rank ? -1 : 1;
    if (first.related === null) return second.related === null ? 0 : -1;
    if (second.related === null) return 1;
    return compareSpans(first.related, second.related);
}

export class TrialFindings {
    readonly count: uint32;
    readonly depth: uint32;

    constructor(count: uint32, depth: uint32) {
        this.count = count;
        this.depth = depth;
    }
}

export class Reports {
    private nodes: Counter;
    private priorNodes: uint32 | null;
    private diagnostics: Counter;
    private work: Counter;
    private instances: Counter;
    private readonly depth: uint32;
    private readonly frames: uint32;
    private suspended: uint32;
    private trail: EvaluationTrail;
    private steps: Counter;
    private allocated: Counter;
    private refusal: LimitIssue | null;
    private findings: List<Finding>;
    private requests: List<List<Span>> | null;
    private flowDepth: uint32;

    beginTrial(this: mut<Reports>): TrialFindings {
        const depth = this.flowDepth;
        return new TrialFindings(this.beginFlow(), depth);
    }

    discardTrial(this: mut<Reports>, mark: TrialFindings): boolean {
        if (this.flowDepth <= mark.depth || rowCount(this.findings) < mark.count) throw new Error("Invalid trial boundary");
        const clean = rowCount(this.findings) === mark.count;
        this.flowDepth = mark.depth;
        while (rowCount(this.findings) > mark.count) popRow(this.findings);
        return clean;
    }

    beginFlow(this: mut<Reports>): uint32 {
        this.flowDepth += 1;
        return rowCount(this.findings);
    }

    bodyCheckpoint(): uint32 {
        if (this.flowDepth !== 0 || this.stopped()) throw new Error("Invalid body checkpoint");
        return this.diagnostics.used();
    }

    abandonBody(this: mut<Reports>, checkpoint: uint32): void {
        if (this.stopped()) throw new Error("Invalid body boundary");
        this.diagnostics.rewind(checkpoint);
        this.flowDepth = 0;
        while (rowCount(this.findings) > checkpoint) popRow(this.findings);
    }

    settleFlow(this: mut<Reports>, mark: uint32, stable: boolean): boolean {
        if (this.flowDepth === 0 || mark > rowCount(this.findings)) throw new Error("Invalid flow boundary");
        this.flowDepth -= 1;
        if (!stable) {
            while (rowCount(this.findings) > mark) popRow(this.findings);
            return true;
        }
        if (this.flowDepth === 0) {
            for (let index = mark; index < rowCount(this.findings); index += 1) {
                const finding = rowAt(this.findings, index);
                if (this.stopped()) return false;
                this.refusal = this.diagnostics.admitDiagnostic(finding.code, finding.span);
                if (this.refusal !== null) return false;
            }
        }
        return true;
    }

    constructor(limits: ProjectLimits, work: owned<Counter>) {
        this.priorNodes = null;
        this.suspended = 0;
        this.trail = new EvaluationTrail();
        this.refusal = null;
        this.findings = createList<Finding>();
        this.requests = null;
        this.flowDepth = 0;
        this.nodes = new Counter(budgetNodes, limits.nodes());
        this.diagnostics = new Counter(budgetDiagnostics, limits.diagnostics());
        this.work = move(work);
        this.instances = new Counter(budgetInstances, limits.instances());
        this.depth = limits.depth();
        const evaluation = limits.evaluation();
        this.frames = evaluation.frames();
        this.steps = new Counter(budgetEvaluationSteps, evaluation.steps());
        this.allocated = new Counter(budgetEvaluationBytes, evaluation.bytes());
    }

    stopped(): boolean {
        return this.refusal !== null;
    }

    hasErrors(): boolean { return rowCount(this.findings) !== 0; }
    findingCount(): uint32 { return rowCount(this.findings); }

    attachRequests(this: mut<Reports>, first: uint32, sites: owned<List<Span>>): boolean {
        const count = rowCount(sites);
        const end = rowCount(this.findings);
        if (first === end) return true;
        if (first > end || count === 0 || this.flowDepth !== 0) throw new Error("Invalid specialization findings");
        for (let position = first; position < end; position += 1) {
            const span = rowAt(this.findings, position).span;
            const previous = rowAt(this.findings, position).trailCount();
            if (!this.admitWork(chargeSpecialization, count, span) || !this.admitWork(chargeSpecialization, previous, span)) return false;
        }
        if (this.requests === null) this.requests = createList<List<Span>>();
        const slot = rowCount(this.requests);
        appendRow(this.requests, move(sites));
        for (let position = first; position < end; position += 1) editRow(this.findings, position).attach(slot);
        return true;
    }

    beginSyntaxTrial(this: mut<Reports>): void {
        if (this.stopped() || this.priorNodes !== null) throw new Error("Invalid syntax trial");
        this.priorNodes = this.nodes.used();
    }

    settleSyntaxTrial(this: mut<Reports>, commit: boolean): void {
        if (this.priorNodes === null) throw new Error("Missing syntax trial");
        if (!commit && !this.stopped()) this.nodes.rewind(this.priorNodes);
        this.priorNodes = null;
    }

    nodeCount(): uint32 { return this.nodes.used(); }
    errorCount(): uint32 { return this.diagnostics.used(); }
    limit(this: owned<Reports>): LimitIssue {
        const issue = move(this.refusal);
        this.refusal = null;
        if (issue === null) throw new Error("No reported limit");
        return move(issue);
    }

    induced(this: mut<Reports>, span: Span, parent: EvaluationSite): EvaluationSite {
        return this.trail.induced(span, parent);
    }

    admitEvaluationBytes(this: mut<Reports>, site: EvaluationSite, bytes: uint32): boolean {
        if (this.stopped()) return false;
        this.refusal = this.allocated.admitEvaluation(bytes, site, this.trail);
        return this.refusal === null;
    }

    suspendEvaluation(this: mut<Reports>, active: uint32): TrailMark {
        if (active > this.frames - this.suspended) throw new Error("Unadmitted evaluator stack");
        this.suspended += active;
        return this.trail.suspend();
    }

    resumeEvaluation(this: mut<Reports>, active: uint32, trail: TrailMark): void {
        if (active > this.suspended) throw new Error("Missing evaluator stack");
        this.trail.resume(trail);
        this.suspended -= active;
    }

    admitEvaluation(this: mut<Reports>, site: EvaluationSite, active: uint32, enabled: boolean, bytes: uint32): boolean {
        if (this.stopped()) return false;
        if (enabled) {
            this.refusal = this.steps.admitEvaluation(1, site, this.trail);
            if (this.refusal !== null) return false;
        }
        if (active >= this.frames - this.suspended) {
            this.refusal = new LimitIssue(false, budgetEvaluationFrames, this.suspended + active, 1, this.frames,
                this.trail.refuse(site));
            return false;
        }
        this.refusal = this.allocated.admitEvaluation(bytes, site, this.trail);
        return this.refusal === null;
    }

    admitInstance(this: mut<Reports>, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.instances.admitAt(1, chargeSpecialization.semantic, span);
        return this.refusal === null;
    }

    admitOperation(this: mut<Reports>, site: EvaluationSite): boolean {
        if (this.stopped()) return false;
        this.refusal = this.work.admitEvaluation(1, site, this.trail);
        return this.refusal === null;
    }

    admitWork(this: mut<Reports>, site: SemanticCharge, count: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.work.admitAt(count, site.semantic, span);
        return this.refusal === null;
    }

    enter(this: mut<Reports>, operation: SyntaxCharge, active: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        if (active >= this.depth) {
            const site = Charge.at(span.key(), span, operation.syntax, null, 0);
            this.refusal = new LimitIssue(false, budgetDepth, active, 1, this.depth, move(site));
            return false;
        }
        this.refusal = this.nodes.admitAt(1, operation.syntax, span);
        return this.refusal === null;
    }

    admitNodes(this: mut<Reports>, site: SyntaxCharge, count: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.nodes.admitAt(count, site.syntax, span);
        return this.refusal === null;
    }

    capacity(this: mut<Reports>, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.nodes.capacity(1, Charge.at(span.key(), span, chargeFunction.syntax, null, 0));
        return false;
    }

    lexical(this: mut<Reports>, code: LexicalCode, span: Span): boolean {
        if (this.stopped()) return false;
        return this.report(Finding.simple(code.lexical, span));
    }

    report(this: mut<Reports>, finding: owned<Finding>): boolean {
        if (this.stopped() || this.priorNodes !== null) return false;
        if (this.flowDepth !== 0 && rowCount(this.findings) - this.diagnostics.used() > this.diagnostics.remaining()) return true;
        if (this.flowDepth === 0) {
            this.refusal = this.diagnostics.admitDiagnostic(finding.code, finding.span);
            if (this.refusal !== null) return false;
        }
        appendRow(this.findings, move(finding));
        return true;
    }

    rejection(lines: SourceIndex): Diagnostics {
        if (this.stopped()) throw new Error("Cannot publish a truncated rejection");
        const order = new OrderedPositions(rowCount(this.findings), (first, second) =>
            compareFindings(rowAt(this.findings, first), rowAt(this.findings, second)));
        let items = createList<Diagnostic>();
        for (let index: uint32 = 0; index < order.count(); index += 1) {
            const finding = rowAt(this.findings, order.at(index));
            const slot = finding.requestPosition();
            if (slot === null) appendRow(items, new Diagnostic(finding, lines, null));
            else {
                if (this.requests === null) throw new Error("Missing specialization chain");
                appendRow(items, new Diagnostic(finding, lines, rowAt(this.requests, slot)));
            }
        }
        return new Diagnostics(move(items));
    }
}
