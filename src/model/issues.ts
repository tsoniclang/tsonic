import { type Kind } from "./type-kinds.js";
import { faultBounds, faultConversionRange, faultOverflow, faultShiftRange, faultThrow, faultZeroDivisor, type Fault } from "./operators.js";
import { unreachable } from "./core.js";
import { typeName, type TypeKind } from "./type-names.js";
import { Error, invalidRange, type borrow, type int32, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Charge, Counter, type EvaluationSite, EvaluationTrail, type LexicalCode, LimitIssue, type LinkCode,
    type SemanticCharge, type SourceCode, type SyntaxCharge, type SimpleCode, type OperatorCode, type CapabilityCode,
    type AccessCode, type LocalCode, type MemberCode, type BoundCode, type MismatchCode, type ReleaseCode,
    type SuspensionCode, type ResourceCode, type ExternalCode, type ConstantCode } from "./limits.js";
import { OrderedPositions } from "./order.js";
import type { ModuleKey, ProjectLimits, UnitSource } from "./project.js";
import type { LineLookup } from "./source.js";
import type { Span } from "./span.js";
import type { Expectation, Production, TokenKind } from "./token.js";

type EvaluationFault = "Overflow" | "ZeroDivisor" | "ShiftRange" | "ConversionRange" | "Bounds" | "Throw";

function faultName(fault: Fault): EvaluationFault {
    if (fault.same(faultOverflow)) return "Overflow";
    if (fault.same(faultZeroDivisor)) return "ZeroDivisor";
    if (fault.same(faultShiftRange)) return "ShiftRange";
    if (fault.same(faultConversionRange)) return "ConversionRange";
    if (fault.same(faultBounds)) return "Bounds";
    if (fault.same(faultThrow)) return "Throw";
    throw new Error("Unknown evaluation fault");
}

export type Actual = EvaluationFault | TokenKind | TypeKind | "Fallthrough" | "Type" | uint32;
export type Expected = Expectation | "Value" | TypeKind | "Constructor" | "ImplicitlyCopyable" | "Scalar" | "Numeric" | uint32;

export class Finding {
    readonly code: SourceCode;
    readonly span: Span;
    readonly related: Span | null;
    readonly trail: List<Span> | null;
    private requests: uint32 | null;
    readonly expected: Expected | null;
    readonly actual: Actual | null;
    readonly production: Production | null;
    readonly spelling: string | null;

    private constructor(code: SourceCode, span: Span, related: Span | null, expected: Expected | null,
        actual: Actual | null, production: Production | null, spelling: string | null, trail: owned<List<Span> | null>) {
        this.requests = null;
        this.code = code;
        this.span = span;
        this.related = related;
        this.trail = trail;
        this.expected = expected;
        this.actual = actual;
        this.production = production;
        this.spelling = spelling;
    }

    static release(code: ReleaseCode,
        span: Span, related: Span | null): Finding {
        return new Finding(code, span, related, null, null, null, null, null);
    }

    static suspension(code: SuspensionCode, span: Span, related: Span | null): Finding {
        return new Finding(code, span, related, null, null, null, null, null);
    }

    static resource(code: ResourceCode, span: Span, related: Span | null): Finding {
        return new Finding(code, span, related, null, null, null, null, null);
    }

    static external(code: ExternalCode, span: Span, related: Span | null): Finding {
        return new Finding(code, span, related, null, null, null, null, null);
    }

    static selectionCycle(call: Span, dependency: Span, test: Span): Finding {
        let trail = createList<Span>();
        appendRow(trail, test);
        return new Finding("LOOP02", call, dependency, null, null, null, null, trail);
    }

    static constant(code: ConstantCode, request: Span,
        origin: Span, trail: owned<List<Span>>, fault: Fault | null): Finding {
        return new Finding(code, request, origin, null, fault === null ? null : faultName(fault), null, null, trail);
    }

    static simple(code: SimpleCode, span: Span): Finding {
        return new Finding(code, span, null, null, null, null, null, null);
    }

    static token(span: Span, expected: Expectation, actual: TokenKind): Finding {
        return new Finding("SYN03", span, null, expected, actual, null, null, null);
    }

    static missingBody(span: Span, name: Span): Finding {
        return new Finding("SYN04", span, name, "LBrace", null, null, null, null);
    }

    static reserved(span: Span, spelling: string): Finding {
        return new Finding("SYN05", span, null, "BindingName", null, null, spelling, null);
    }

    static unsupported(span: Span, production: Production, actual: TokenKind): Finding {
        return new Finding("SYN06", span, null, null, actual, production, null, null);
    }

    static duplicate(span: Span, first: Span): Finding {
        return new Finding("BIND01", span, first, null, null, null, null, null);
    }

    static link(code: LinkCode, span: Span, spelling: string, related: Span | null): Finding {
        return new Finding(code, span, related, null, null, null, spelling, null);
    }

    static invalidDecorator(span: Span, spelling: string, related: Span | null): Finding {
        return new Finding("BIND05", span, related, null, null, "Decorator", spelling, null);
    }

    static missingValue(span: Span, spelling: string): Finding {
        return new Finding("BIND04", span, null, null, null, null, spelling, null);
    }

    static missingType(span: Span, spelling: string): Finding {
        return new Finding("BIND02", span, null, null, null, null, spelling, null);
    }

    static cyclicAlias(span: Span, definition: Span): Finding {
        return new Finding("BIND03", span, definition, null, null, null, null, null);
    }

    static arity(span: Span, definition: Span | null, expected: uint32, actual: uint32): Finding {
        return new Finding("SIG03", span, definition, expected, actual, null, null, null);
    }

    static operator(code: OperatorCode, span: Span, origin: Span | null): Finding {
        return new Finding(code, span, origin, null, null, null, null, null);
    }

    static staticArgument(span: Span, binder: Span | null): Finding {
        return new Finding("KIND03", span, binder, null, null, null, null, null);
    }

    static kindBound(span: Span): Finding {
        return new Finding("KIND01", span, null, null, null, null, null, null);
    }

    static kindArgument(span: Span, binder: Span, expected: uint32, actual: uint32): Finding {
        return new Finding("KIND02", span, binder, expected, actual, null, null, null);
    }

    static notConstructor(span: Span, definition: Span | null): Finding {
        return new Finding("SIG04", span, definition, "TypeConstructor", "Type", null, null, null);
    }

    static overloadedEntry(span: Span, first: Span): Finding {
        return new Finding("ENTRY04", span, first, null, null, null, null, null);
    }

    static entryResult(span: Span, actual: Kind): Finding {
        return new Finding("ENTRY02", span, null, "Void", typeName(actual), null, null, null);
    }

    static unselected(span: Span, declaration: Span | null): Finding {
        return new Finding("BODY05", span, declaration, "Callable", null, null, null, null);
    }

    static callArity(span: Span, origin: Span | null, expected: uint32, actual: uint32): Finding {
        return new Finding("CALL02", span, origin, expected, actual, null, null, null);
    }

    static capability(code: CapabilityCode, site: Span, related: Span | null): Finding {
        return new Finding(code, site, related, null, null, null, null, null);
    }

    static access(code: AccessCode, site: Span, related: Span | null): Finding {
        return new Finding(code, site, related, null, null, null, null, null);
    }

    static local(code: LocalCode, site: Span, origin: Span): Finding {
        return new Finding(code, site, origin, null, null, null, null, null);
    }

    static member(code: MemberCode,
        site: Span, related: Span | null): Finding {
        return new Finding(code, site, related, null, null, null, null, null);
    }

    static notConstructible(span: Span, origin: Span | null, spelling: string): Finding {
        return new Finding("CALL05", span, origin, "Constructor", null, null, spelling, null);
    }

    static ambiguousCall(span: Span, declaration: Span): Finding {
        return new Finding("CALL04", span, declaration, null, null, null, null, null);
    }

    static bound(code: BoundCode, count: Span, operand: Span, limit: uint32, actual: uint32): Finding {
        return new Finding(code, count, operand, limit, actual, null, null, null);
    }

    trailCount(): uint32 { return this.trail === null ? 0 : rowCount(this.trail); }

    requestPosition(): uint32 | null { return this.requests; }

    attach(this: mut<Finding>, position: uint32): void {
        if (this.requests !== null) throw new Error("Repeated specialization chain");
        this.requests = position;
    }

    static mismatch(code: MismatchCode, span: Span, origin: Span | null,
        expected: Expected, actual: Actual): Finding {
        return new Finding(code, span, origin, expected, actual, null, null, null);
    }

    static fallthrough(span: Span, result: Span, expected: Kind): Finding {
        return new Finding("BODY01", span, result, typeName(expected), "Fallthrough", null, null, null);
    }
}

export class Location {
    readonly #path: string;
    readonly #span: Span;
    readonly #line: uint32;
    readonly #column: uint32;

    constructor(span: Span, unit: UnitSource, point: LineLookup) {
        const line = point.ordinal();
        const column = point.column();
        if (span.key().compare(unit.key()) !== 0 || line === null || column === null || !span.within(unit.text().length)) {
            throw new Error("Location outside scanned text");
        }
        this.#path = unit.diagnosticPath();
        this.#span = span;
        this.#line = line;
        this.#column = column;
    }

    key(): ModuleKey { return this.#span.key(); }
    diagnosticPath(): string { return this.#path; }
    span(): Span { return this.#span; }
    line(): uint32 { return this.#line; }
    column(): uint32 { return this.#column; }
}

export interface SourceIndex {
    location(span: Span): Location;
}

export class RelatedSites {
    readonly #items: List<Location> | null;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        const trail: borrow<List<Span> | null> = finding.trail;
        if (finding.related === null && finding.trailCount() === 0 && requests === null) {
            this.#items = null;
        } else {
            let items = createList<Location>();
            if (finding.related !== null) appendRow(items, lines.location(finding.related));
            if (trail !== null) {
                for (let index: uint32 = 0; index < rowCount(trail); index += 1) {
                    appendRow(items, lines.location(rowAt(trail, index)));
                }
            }
            if (requests !== null) {
                const first = finding.related !== null && compareSpans(finding.related, rowAt(requests, 0)) === 0 ? 1 : 0;
                for (let slot: uint32 = first; slot < rowCount(requests); slot += 1) {
                    appendRow(items, lines.location(rowAt(requests, slot)));
                }
            }
            this.#items = items;
        }
    }

    count(): uint32 { return this.#items === null ? 0 : rowCount(this.#items); }

    at(position: owned<uint32>): borrow<Location> {
        if (this.#items === null) invalidRange("Invalid related site");
        return rowAt(this.#items, position);
    }
}

export class Diagnostic {
    readonly #code: SourceCode;
    readonly #expected: Expected | null;
    readonly #actual: Actual | null;
    readonly #production: Production | null;
    readonly #spelling: string | null;
    readonly #primary: Location;
    readonly #related: RelatedSites;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.#code = finding.code;
        this.#expected = finding.expected;
        this.#actual = finding.actual;
        this.#production = finding.production;
        this.#spelling = finding.spelling;
        this.#primary = lines.location(finding.span);
        this.#related = new RelatedSites(finding, lines, requests);
    }

    code(): SourceCode { return this.#code; }
    key(): ModuleKey { return this.#primary.key(); }
    diagnosticPath(): string { return this.#primary.diagnosticPath(); }
    span(): Span { return this.#primary.span(); }
    line(): uint32 { return this.#primary.line(); }
    column(): uint32 { return this.#primary.column(); }
    related(): borrow<RelatedSites> { return this.#related; }
    expected(): Expected | null { return this.#expected; }
    actual(): Actual | null { return this.#actual; }
    production(): Production | null { return this.#production; }
    spelling(): string | null { return this.#spelling; }
}

export class Diagnostics {
    readonly #items: List<Diagnostic>;

    constructor(items: owned<List<Diagnostic>>) {
        if (rowCount(items) === 0) throw new Error("Empty rejection");
        this.#items = items;
    }

    count(): uint32 { return rowCount(this.#items); }
    at(position: owned<uint32>): borrow<Diagnostic> { return rowAt(this.#items, position); }
}

function rank(code: SourceCode): uint32 {
    if (code === "SYN01") return 0;
    if (code === "SYN02") return 1;
    if (code === "SYN03") return 2;
    if (code === "SYN04") return 3;
    if (code === "SYN05") return 4;
    if (code === "SYN06") return 5;
    if (code === "SYN07") return 6;
    if (code === "SYN08") return 7;
    if (code === "SYN09") return 8;
    if (code === "SYN10") return 9;
    if (code === "BIND01") return 10;
    if (code === "BIND02") return 11;
    if (code === "BIND03") return 12;
    if (code === "BIND04") return 13;
    if (code === "SIG01") return 14;
    if (code === "SIG02") return 15;
    if (code === "SIG03") return 16;
    if (code === "SIG04") return 17;
    if (code === "ENTRY01") return 18;
    if (code === "ENTRY02") return 19;
    if (code === "ENTRY03") return 20;
    if (code === "ENTRY04") return 21;
    if (code === "ENTRY05") return 22;
    if (code === "BODY01") return 23;
    if (code === "BODY02") return 24;
    if (code === "BODY03") return 25;
    if (code === "BODY04") return 26;
    if (code === "BODY05") return 27;
    if (code === "LINK01") return 28;
    if (code === "LINK02") return 29;
    if (code === "LINK03") return 30;
    if (code === "LINK04") return 31;
    if (code === "LINK05") return 32;
    if (code === "LINK06") return 33;
    if (code === "CALL01") return 34;
    if (code === "CALL02") return 35;
    if (code === "CALL03") return 36;
    if (code === "CALL04") return 37;
    if (code === "NUM01") return 38;
    if (code === "NUM02") return 39;
    if (code === "NUM03") return 40;
    if (code === "NUM04") return 41;
    if (code === "BIND05") return 42;
    if (code === "CALL05") return 43;
    if (code === "SIG05") return 44;
    if (code === "SIG06") return 45;
    if (code === "FIELD01") return 46;
    if (code === "FIELD02") return 47;
    if (code === "FIELD03") return 48;
    if (code === "FIELD04") return 49;
    if (code === "FIELD05") return 50;
    if (code === "FIELD06") return 51;
    if (code === "SIG07") return 52;
    if (code === "LOCAL01") return 53;
    if (code === "LOCAL02") return 54;
    if (code === "LOCAL03") return 55;
    if (code === "SIG08") return 56;
    if (code === "ACCESS01") return 57;
    if (code === "ACCESS02") return 58;
    if (code === "ACCESS03") return 59;
    if (code === "CAP01") return 60;
    if (code === "CAP02") return 61;
    if (code === "CAP03") return 62;
    if (code === "CAP04") return 63;
    if (code === "SIG09") return 64;
    if (code === "IMPL01") return 65;
    if (code === "IMPL02") return 66;
    if (code === "KIND01") return 67;
    if (code === "KIND02") return 68;
    if (code === "OP01") return 69;
    if (code === "OP02") return 70;
    if (code === "OP03") return 71;
    if (code === "SIG10") return 72;
    if (code === "BOUND01") return 73;
    if (code === "CALL06") return 74;
    if (code === "LOOP01") return 75;
    if (code === "LOOP02") return 76;
    if (code === "CONST01") return 77;
    if (code === "CONST02") return 78;
    if (code === "CONST03") return 79;
    if (code === "CONST04") return 80;
    if (code === "KIND03") return 81;
    if (code === "MOVE01") return 82;
    if (code === "MOVE02") return 83;
    if (code === "INDEX01") return 84;
    if (code === "INDEX02") return 85;
    if (code === "ORIGIN01") return 88;
    if (code === "ORIGIN02") return 89;
    if (code === "LOAN01") return 90;
    if (code === "LOAN02") return 91;
    if (code === "DROP01") return 100;
    if (code === "DROP02") return 101;
    if (code === "DROP03") return 102;
    if (code === "FINISH01") return 103;
    if (code === "FINISH02") return 104;
    if (code === "FINISH03") return 105;
    if (code === "CLOSE01") return 106;
    if (code === "ARROW01") return 86;
    if (code === "ARROW02") return 87;
    if (code === "EXTERNAL01") return 92;
    if (code === "EXTERNAL02") return 93;
    if (code === "UNSAFE01") return 94;
    if (code === "UNSAFE02") return 95;
    if (code === "UNSAFE03") return 96;
    if (code === "RESOURCE01") return 97;
    if (code === "LOCK01") return 98;
    if (code === "LOCK02") return 99;
    if (code === "SUSPEND01") return 120;
    if (code === "SUSPEND02") return 121;
    if (code === "SUSPEND03") return 122;
    if (code === "SEND01") return 123;
    return unreachable(code);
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
    if (first.code !== second.code) return rank(first.code) < rank(second.code) ? -1 : 1;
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
    private nestingFailure: LimitIssue | null;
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
                if (!this.diagnostics.admitAt(1, finding.code, finding.span)) return false;
            }
        }
        return true;
    }

    constructor(limits: ProjectLimits, work: owned<Counter>) {
        this.priorNodes = null;
        this.suspended = 0;
        this.trail = new EvaluationTrail();
        this.nestingFailure = null;
        this.findings = createList<Finding>();
        this.requests = null;
        this.flowDepth = 0;
        this.nodes = new Counter("nodes", limits.nodes());
        this.diagnostics = new Counter("diagnostics", limits.diagnostics());
        this.work = work;
        this.instances = new Counter("instances", limits.instances());
        this.depth = limits.depth();
        const evaluation = limits.evaluation();
        this.frames = evaluation.frames();
        this.steps = new Counter("evaluationSteps", evaluation.steps());
        this.allocated = new Counter("evaluationBytes", evaluation.bytes());
    }

    stopped(): boolean {
        return this.nestingFailure !== null || this.nodes.stopped() || this.diagnostics.stopped() || this.work.stopped()
            || this.instances.stopped() || this.steps.stopped() || this.allocated.stopped();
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
            if (!this.admitWork("specialization", count, span) || !this.admitWork("specialization", previous, span)) return false;
        }
        if (this.requests === null) this.requests = createList<List<Span>>();
        const slot = rowCount(this.requests);
        appendRow(this.requests, sites);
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
        if (this.nestingFailure !== null) return this.nestingFailure;
        if (this.work.stopped()) return this.work.issue();
        if (this.instances.stopped()) return this.instances.issue();
        if (this.steps.stopped()) return this.steps.issue();
        if (this.allocated.stopped()) return this.allocated.issue();
        return this.nodes.stopped() ? this.nodes.issue() : this.diagnostics.issue();
    }

    induced(this: mut<Reports>, span: Span, parent: EvaluationSite): EvaluationSite {
        return this.trail.induced(span, parent);
    }

    admitEvaluationBytes(this: mut<Reports>, site: EvaluationSite, bytes: uint32): boolean {
        return !this.stopped() && this.allocated.admitEvaluation(bytes, site, this.trail);
    }

    suspendEvaluation(this: mut<Reports>, active: uint32): EvaluationTrail {
        if (active > this.frames - this.suspended) throw new Error("Unadmitted evaluator stack");
        this.suspended += active;
        const trail = this.trail;
        this.trail = new EvaluationTrail();
        return trail;
    }

    resumeEvaluation(this: mut<Reports>, active: uint32, trail: owned<EvaluationTrail>): void {
        if (active > this.suspended) throw new Error("Missing evaluator stack");
        this.suspended -= active;
        this.trail = trail;
    }

    admitEvaluation(this: mut<Reports>, site: EvaluationSite, active: uint32, enabled: boolean, bytes: uint32): boolean {
        if (this.stopped()) return false;
        if (enabled && !this.steps.admitEvaluation(1, site, this.trail)) return false;
        if (active >= this.frames - this.suspended) {
            this.nestingFailure = new LimitIssue("budget", "evaluationFrames", this.suspended + active, 1, this.frames,
                this.trail.refuse(site));
            return false;
        }
        return this.allocated.admitEvaluation(bytes, site, this.trail);
    }

    admitInstance(this: mut<Reports>, span: Span): boolean {
        if (this.stopped()) return false;
        return this.instances.admitAt(1, "specialization", span);
    }

    admitOperation(this: mut<Reports>, site: EvaluationSite): boolean {
        return !this.stopped() && this.work.admitEvaluation(1, site, this.trail);
    }

    admitWork(this: mut<Reports>, site: SemanticCharge, count: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        return this.work.admitAt(count, site, span);
    }

    enter(this: mut<Reports>, operation: SyntaxCharge, active: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        if (active >= this.depth) {
            const site = new Charge(span.key(), span, operation, null, 0);
            this.nestingFailure = new LimitIssue("budget", "depth", active, 1, this.depth, site);
            return false;
        }
        return this.nodes.admitAt(1, operation, span);
    }

    admitNodes(this: mut<Reports>, site: SyntaxCharge, count: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        return this.nodes.admitAt(count, site, span);
    }

    capacity(this: mut<Reports>, span: Span): boolean {
        if (this.stopped()) return false;
        return this.nodes.capacity(1, new Charge(span.key(), span, "function", null, 0));
    }

    lexical(this: mut<Reports>, code: LexicalCode, span: Span): boolean {
        if (this.stopped()) return false;
        return this.report(Finding.simple(code, span));
    }

    report(this: mut<Reports>, finding: owned<Finding>): boolean {
        if (this.stopped() || this.priorNodes !== null) return false;
        if (this.flowDepth !== 0 && rowCount(this.findings) - this.diagnostics.used() > this.diagnostics.remaining()) return true;
        if (this.flowDepth === 0 && !this.diagnostics.admitAt(1, finding.code, finding.span)) return false;
        appendRow(this.findings, finding);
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
        return new Diagnostics(items);
    }
}
