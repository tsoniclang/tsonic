// Reports collects findings, charges limits and publishes ordered diagnostics.
// A finding holds the source detail. A diagnostic adds line positions and related locations.
// Problems keeps the first refusal while the project inputs are being admitted.
import type { Dimension } from "../platform/vocabulary.js";
import { OrderedPositions } from "../base/order.js";
import { move, Error, type int32, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { EvaluationLimits, type ProjectLimits } from "../source/limits.js";
import { compareSpans, type Span } from "../source/span.js";
import { Charge } from "./charge.js";
import { budgetDepth, budgetDiagnostics, budgetEvaluationBytes, budgetEvaluationFrames, budgetEvaluationSteps,
    budgetInstances, budgetNodes, chargeFunction, chargeSpecialization, type Activity } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import { Counter } from "./counter.js";
import { Diagnostic, Diagnostics } from "./diagnostics.js";
import { Finding } from "./finding.js";
import { LimitIssue, Usage } from "./refusal.js";
import type { SourceIndex } from "./location.js";
import { type EvaluationSite, EvaluationTrail, type TrailMark } from "./trail.js";

function compareFindings(first: Finding, second: Finding): int32 {
    const primary = compareSpans(first.span, second.span);
    if (primary !== 0) return primary;
    if (first.code().priority !== second.code().priority) return first.code().priority < second.code().priority ? -1 : 1;
    const left = first.related();
    const right = second.related();
    if (left === null) return right === null ? 0 : -1;
    if (right === null) return 1;
    return compareSpans(left, right);
}

// A project may request a smaller limit than the host can accommodate.
export const maximumNesting: uint32 = 128;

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

    private closeFlow(this: mut<Reports>, mark: uint32): void {
        if (this.flowDepth === 0 || mark > rowCount(this.findings)) throw new Error("Invalid flow boundary");
        this.flowDepth -= 1;
    }

    discardFlow(this: mut<Reports>, mark: uint32): void {
        this.closeFlow(mark);
        while (rowCount(this.findings) > mark) popRow(this.findings);
    }

    commitFlow(this: mut<Reports>, mark: uint32): boolean {
        this.closeFlow(mark);
        if (this.flowDepth === 0) {
            for (let index = mark; index < rowCount(this.findings); index += 1) {
                const finding = rowAt(this.findings, index);
                if (this.stopped()) return false;
                this.refusal = this.diagnostics.admitDiagnostic(finding.code(), finding.span);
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
        this.nodes = new Counter(budgetNodes, limits.source.nodes);
        this.diagnostics = new Counter(budgetDiagnostics, limits.source.diagnostics);
        this.work = move(work);
        this.instances = new Counter(budgetInstances, limits.analysis.instances);
        this.depth = limits.analysis.depth < maximumNesting ? limits.analysis.depth : maximumNesting;
        const evaluation = limits.evaluation;
        this.frames = evaluation.frames;
        this.steps = new Counter(budgetEvaluationSteps, evaluation.steps);
        this.allocated = new Counter(budgetEvaluationBytes, evaluation.bytes);
    }

    evaluation(): EvaluationLimits {
        return new EvaluationLimits(this.steps.remaining(), this.frames, this.allocated.remaining());
    }

    exhausted(this: mut<Reports>, issue: owned<LimitIssue>): void {
        if (!this.stopped()) this.refusal = move(issue);
    }

    stopped(): boolean {
        return this.refusal !== null;
    }

    latestCode(): DiagnosticCode {
        const count = rowCount(this.findings);
        if (count === 0) throw new Error("Missing failure diagnostic");
        return rowAt(this.findings, count - 1).code();
    }

    spanAt(position: uint32): Span { return rowAt(this.findings, position).span; }
    codeAt(position: uint32): DiagnosticCode { return rowAt(this.findings, position).code(); }

    refusedDimension(): Dimension | null {
        return this.refusal === null ? null : this.refusal.usage.dimension.name;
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

    commitSyntaxTrial(this: mut<Reports>): void {
        if (this.priorNodes === null) throw new Error("Missing syntax trial");
        this.priorNodes = null;
    }

    discardSyntaxTrial(this: mut<Reports>): void {
        if (this.priorNodes === null) throw new Error("Missing syntax trial");
        if (!this.stopped()) this.nodes.rewind(this.priorNodes);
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

    admitEvaluation(this: mut<Reports>, site: EvaluationSite, active: uint32, bytes: uint32): boolean {
        if (this.stopped()) return false;
        this.refusal = this.steps.admitEvaluation(1, site, this.trail);
        return this.admitFrame(site, active, bytes);
    }

    admitFrame(this: mut<Reports>, site: EvaluationSite, active: uint32, bytes: uint32): boolean {
        if (this.stopped()) return false;
        if (active >= this.frames - this.suspended) {
            const usage = new Usage(budgetEvaluationFrames, this.suspended + active, this.frames);
            this.refusal = LimitIssue.budget(move(usage), 1, this.trail.refuse(site));
            return false;
        }
        this.refusal = this.allocated.admitEvaluation(bytes, site, this.trail);
        return this.refusal === null;
    }

    admitInstance(this: mut<Reports>, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.instances.admitAt(1, chargeSpecialization, span);
        return this.refusal === null;
    }

    admitOperation(this: mut<Reports>, site: EvaluationSite): boolean {
        if (this.stopped()) return false;
        this.refusal = this.work.admitEvaluation(1, site, this.trail);
        return this.refusal === null;
    }

    // Takes work without a place. False if it does not fit; then `admitWork` with the place refuses it.
    spend(this: mut<Reports>, count: uint32): boolean { return !this.stopped() && this.work.take(count); }

    admitWork(this: mut<Reports>, site: Activity, count: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.work.admitAt(count, site, span);
        return this.refusal === null;
    }

    checkDepth(this: mut<Reports>, operation: Activity, active: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        if (active >= this.depth) {
            const site = Charge.at(span, operation);
            this.refusal = LimitIssue.budget(new Usage(budgetDepth, active, this.depth), 1, move(site));
            return false;
        }
        return true;
    }

    enter(this: mut<Reports>, operation: Activity, active: uint32, span: Span): boolean {
        return this.checkDepth(operation, active, span) && this.admitNodes(operation, 1, span);
    }

    admitNodes(this: mut<Reports>, site: Activity, count: uint32, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.nodes.admitAt(count, site, span);
        return this.refusal === null;
    }

    capacity(this: mut<Reports>, span: Span): boolean {
        if (this.stopped()) return false;
        this.refusal = this.nodes.capacity(1, Charge.at(span, chargeFunction));
        return false;
    }

    lexical(this: mut<Reports>, code: DiagnosticCode, span: Span): boolean {
        if (this.stopped()) return false;
        return this.report(Finding.plain(code, span, null));
    }

    report(this: mut<Reports>, finding: owned<Finding>): boolean {
        if (this.stopped() || this.priorNodes !== null) return false;
        if (this.flowDepth !== 0 && rowCount(this.findings) - this.diagnostics.used() > this.diagnostics.remaining()) return true;
        if (this.flowDepth === 0) {
            this.refusal = this.diagnostics.admitDiagnostic(finding.code(), finding.span);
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
