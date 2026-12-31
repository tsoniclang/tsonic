import { requestWidth } from "../platform/input.js";
// Reports collects findings, charges limits and publishes ordered diagnostics.
// A finding holds the source detail. A diagnostic adds line positions and related locations.
// Problems keeps the first refusal while the project inputs are being admitted.
import type { Dimension } from "../platform/vocabulary.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { OrderedPositions } from "../base/order/order.js";
import { move, Error, type int32, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { type Catalog, Extents } from "../source/catalog.js";
import { EvaluationLimits, type ProjectLimits } from "../source/limits.js";
import { compareSpans, type Span } from "../source/span.js";
import { Charge } from "./charge.js";
import {
    budgetDepth,
    budgetDiagnostics,
    budgetInstances,
    budgetNodes,
    chargeFunction,
    chargeSpecialization,
    type Activity,
} from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import { Counter } from "./counter.js";
import { Diagnostic, Diagnostics } from "./diagnostics.js";
import { Finding } from "./finding.js";
import { LimitIssue, Usage } from "./refusal.js";
import type { SourceIndex } from "./location.js";
import { InputCause, InputSite } from "./input.js";
import { type Application, MadePlaces, type MadeText, MadeTexts } from "./made.js";

function compareFindings(first: Finding, second: Finding): int32 {
    const primary = compareSpans(first.site, second.site);
    if (primary !== 0) {
        return primary;
    }
    const inside = compareSpans(first.span, second.span);
    if (inside !== 0) {
        return inside;
    }
    if (first.code().priority !== second.code().priority) {
        return first.code().priority < second.code().priority ? -1 : 1;
    }
    const left = first.related();
    const right = second.related();
    if (left === null) {
        return right === null ? 0 : -1;
    }
    if (right === null) {
        return 1;
    }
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
    inspecting: boolean;
    private bytes: Counter | null;
    private nodes: Counter;
    private priorNodes: uint32 | null;
    private diagnostics: Counter;
    private work: Counter;
    private instances: Counter;
    // The instances of a search, which nobody keeps. The group and the program pay for the same ones.
    private searched: Counter;
    private searching: boolean;
    private readonly depth: uint32;
    private readonly limits: EvaluationLimits;
    private refusal: LimitIssue | null;
    // The check has met something that has to be found first. It ends as after a refusal, and nothing it says counts.
    private waiting: boolean;
    private findings: List<Finding>;
    private requests: List<List<Span>> | null;
    private flowDepth: uint32;
    // The place in the program that is named for one in the source of the language.
    private place: Span | null;
    private made: MadeTexts;

    beginTrial(this: mut<Reports>): TrialFindings {
        const depth = this.flowDepth;
        return new TrialFindings(this.beginFlow(), depth);
    }

    discardTrial(this: mut<Reports>, mark: TrialFindings): boolean {
        if (this.flowDepth <= mark.depth || rowCount(this.findings) < mark.count) {
            throw new Error("Invalid trial boundary");
        }
        const clean = rowCount(this.findings) === mark.count;
        this.flowDepth = mark.depth;
        while (rowCount(this.findings) > mark.count) {
            popRow(this.findings);
        }
        return clean;
    }

    // Moves the findings since `mark` out of the trial, the last one first.
    withdraw(this: mut<Reports>, mark: uint32, kept: mut<List<Finding>>): void {
        while (rowCount(this.findings) > mark) {
            appendRow(kept, popRow(this.findings));
        }
    }

    beginFlow(this: mut<Reports>): uint32 {
        this.flowDepth += 1;
        return rowCount(this.findings);
    }

    private closeFlow(this: mut<Reports>, mark: uint32): void {
        if (this.flowDepth === 0 || mark > rowCount(this.findings)) {
            throw new Error("Invalid flow boundary");
        }
        this.flowDepth -= 1;
    }

    discardFlow(this: mut<Reports>, mark: uint32): void {
        this.closeFlow(mark);
        while (rowCount(this.findings) > mark) {
            popRow(this.findings);
        }
    }

    commitFlow(this: mut<Reports>, mark: uint32): boolean {
        this.closeFlow(mark);
        if (this.flowDepth === 0) {
            for (let index = mark; index < rowCount(this.findings); index += 1) {
                const finding = rowAt(this.findings, index);
                if (this.stopped()) {
                    return false;
                }
                this.refusal = this.diagnostics.admitDiagnostic(finding.code(), finding.span);
                if (this.refusal !== null) {
                    return false;
                }
            }
        }
        return true;
    }

    constructor(limits: ProjectLimits, work: owned<Counter>) {
        this.inspecting = false;
        this.priorNodes = null;
        this.refusal = null;
        this.waiting = false;
        this.findings = createList<Finding>();
        this.requests = null;
        this.flowDepth = 0;
        this.place = null;
        this.made = new MadeTexts();
        this.bytes = null;
        this.nodes = new Counter(budgetNodes, limits.source.nodes);
        this.diagnostics = new Counter(budgetDiagnostics, limits.source.diagnostics);
        this.work = move(work);
        this.instances = new Counter(budgetInstances, limits.analysis.instances);
        this.searched = new Counter(budgetInstances, limits.analysis.instances);
        this.searching = false;
        this.depth = limits.analysis.depth < maximumNesting ? limits.analysis.depth : maximumNesting;
        this.limits = limits.evaluation;
    }

    standIn(this: mut<Reports>, place: Span): void {
        this.place = place;
    }

    continueBytes(this: mut<Reports>, bytes: owned<Counter>): void {
        if (this.bytes !== null) {
            throw new Error("Source bytes already admitted");
        }
        this.bytes = move(bytes);
    }

    admitText(this: mut<Reports>, count: uint32, site: Span): boolean {
        if (this.stopped()) {
            return false;
        }
        if (this.bytes === null) {
            throw new Error("Missing source byte account");
        }
        this.refusal = this.bytes.admitAt(count, chargeFunction, site);
        return this.refusal === null;
    }

    // Every text is here before the first finding in it.
    addText(this: mut<Reports>, number: uint32, text: owned<MadeText>): void {
        this.made.add(number, move(text));
    }

    evaluation(): EvaluationLimits {
        return this.limits;
    }
    mostInstances(): uint32 {
        return this.instances.most();
    }

    exhausted(this: mut<Reports>, issue: owned<LimitIssue>): void {
        if (!this.stopped()) {
            this.refusal = move(issue);
        }
    }

    stopped(): boolean {
        return this.waiting || this.refusal !== null;
    }

    // False if a limit was reached before.
    suspend(this: mut<Reports>): boolean {
        if (this.stopped()) {
            return false;
        }
        this.waiting = true;
        return true;
    }

    // Whether the findings can still be dropped.
    trying(): boolean {
        return this.flowDepth !== 0;
    }

    // Whoever drops the findings of the check goes on.
    resume(this: mut<Reports>): void {
        this.waiting = false;
    }

    latestCode(): DiagnosticCode {
        const count = rowCount(this.findings);
        if (count === 0) {
            throw new Error("Missing failure diagnostic");
        }
        return rowAt(this.findings, count - 1).code();
    }

    private inputSite(
        span: Span,
        made: MadePlaces,
        lines: SourceIndex,
        read: (span: Span) => string | null,
    ): InputSite {
        const value = span.key().text() === null ? read(span) : this.made.piece(span);
        return new InputSite(made.locate(span, lines), value);
    }

    causeAt(position: uint32, lines: SourceIndex, read: (span: Span) => string | null): InputCause {
        const finding = rowAt(this.findings, position);
        const made = new MadePlaces(this.made);
        const related = finding.related();
        const site = this.inputSite(finding.span, made, lines, read);
        const reason = related === null ? null : this.inputSite(related, made, lines, read);
        return new InputCause(finding.code().name, site, reason);
    }

    spanAt(position: uint32): Span {
        return rowAt(this.findings, position).span;
    }
    codeAt(position: uint32): DiagnosticCode {
        return rowAt(this.findings, position).code();
    }

    refusedDimension(): Dimension | null {
        return this.refusal === null ? null : this.refusal.usage.dimension.name;
    }

    hasErrors(): boolean {
        return rowCount(this.findings) !== 0;
    }
    attachApplications(this: mut<Reports>, first: uint32, calls: owned<List<Application>>): void {
        if (first < rowCount(this.findings)) {
            editRow(this.findings, first).applications = move(calls);
        }
    }

    findingCount(): uint32 {
        return rowCount(this.findings);
    }

    // Also in a trial. The places are dropped with their findings.
    attachRequests(this: mut<Reports>, first: uint32, sites: owned<List<Span>>): boolean {
        const count = rowCount(sites);
        const end = rowCount(this.findings);
        if (first === end) {
            return true;
        }
        if (first > end || count === 0) {
            throw new Error("Invalid specialization findings");
        }
        for (let position = first; position < end; position += 1) {
            const span = rowAt(this.findings, position).span;
            const previous = rowAt(this.findings, position).trailCount();
            if (
                !this.admitWork(chargeSpecialization, count, span) ||
                !this.admitWork(chargeSpecialization, previous, span)
            ) {
                return false;
            }
        }
        if (this.requests === null) {
            this.requests = createList<List<Span>>();
        }
        const slot = rowCount(this.requests);
        appendRow(this.requests, move(sites));
        for (let position = first; position < end; position += 1) {
            editRow(this.findings, position).attach(slot);
        }
        return true;
    }

    beginSyntaxTrial(this: mut<Reports>): void {
        if (this.stopped() || this.priorNodes !== null) {
            throw new Error("Invalid syntax trial");
        }
        this.priorNodes = this.nodes.used();
    }

    commitSyntaxTrial(this: mut<Reports>): void {
        if (this.priorNodes === null) {
            throw new Error("Missing syntax trial");
        }
        this.priorNodes = null;
    }

    discardSyntaxTrial(this: mut<Reports>): void {
        if (this.priorNodes === null) {
            throw new Error("Missing syntax trial");
        }
        if (!this.stopped()) {
            this.nodes.rewind(this.priorNodes);
        }
        this.priorNodes = null;
    }

    nodeCount(): uint32 {
        return this.nodes.used();
    }
    errorCount(): uint32 {
        return this.diagnostics.used();
    }
    // The catalog has the texts of the places.
    limit(this: owned<Reports>, catalog: Catalog): LimitIssue {
        const issue = move(this.refusal);
        this.refusal = null;
        if (issue === null) {
            throw new Error("No reported limit");
        }
        const made = new MadePlaces(this.made);
        const places = new Extents(catalog);
        return move(issue).shown(this.place, made, places);
    }

    takeInstance(this: mut<Reports>): boolean {
        return !this.stopped() && (this.searching ? this.searched.take(1) : this.instances.take(1));
    }

    instanceLimit(this: mut<Reports>, site: Span, requests: List<Span>): void {
        if (this.stopped()) {
            return;
        }
        const usage = this.searching ? this.searched.usage() : this.instances.usage();
        const charge = Charge.chain(chargeSpecialization.name, site, requests, rowCount(requests));
        this.refusal = LimitIssue.budget(move(usage), requestWidth(1), move(charge));
    }

    beginSearch(this: mut<Reports>, prior: uint32): void {
        if (this.searching) {
            throw new Error("Nested search");
        }
        this.searched.clear();
        if (!this.searched.take(prior)) {
            throw new Error("Invalid resumed search");
        }
        this.searching = true;
    }

    endSearch(this: mut<Reports>): uint32 {
        this.searching = false;
        return this.searched.used();
    }

    // Pays for rows of the caller, which have no place in a source.
    refusedRows(this: mut<Reports>, count: uint32): LimitIssue | null {
        return this.work.admit(count, Charge.inventory());
    }

    // Takes work without a place. False if it does not fit; then `admitWork` with the place refuses it.
    spend(this: mut<Reports>, count: uint32): boolean {
        return !this.stopped() && this.work.take(count);
    }

    admitWork(this: mut<Reports>, site: Activity, count: uint32, span: Span): boolean {
        if (this.stopped()) {
            return false;
        }
        this.refusal = this.work.admitAt(count, site, span);
        return this.refusal === null;
    }

    canNest(active: uint32): boolean {
        return active < this.depth;
    }

    private depthLimit(this: mut<Reports>, active: uint32, charge: owned<Charge>): boolean {
        this.refusal = LimitIssue.budget(new Usage(budgetDepth, active, this.depth), 1, move(charge));
        return false;
    }

    checkDepth(this: mut<Reports>, operation: Activity, active: uint32, span: Span): boolean {
        if (this.stopped()) {
            return false;
        }
        return this.canNest(active) || this.depthLimit(active, Charge.at(span, operation));
    }

    textDepthLimit(this: mut<Reports>, active: uint32, span: Span, calls: owned<List<Application>>): boolean {
        if (this.stopped()) {
            return false;
        }
        const count = rowCount(calls);
        if (count !== 0) {
            const last = rowAt(calls, count - 1).site;
            this.made.follow(last, calls);
        }
        let requests = createList<Span>();
        for (let i = rowCount(calls); i > 0; i -= 1) {
            appendRow(requests, rowAt(calls, i - 1).site);
        }
        return this.depthLimit(active, Charge.chain(chargeSpecialization.name, span, requests, rowCount(requests)));
    }

    enter(this: mut<Reports>, operation: Activity, active: uint32, span: Span): boolean {
        return this.checkDepth(operation, active, span) && this.admitNodes(operation, 1, span);
    }

    admitNodes(this: mut<Reports>, site: Activity, count: uint32, span: Span): boolean {
        if (this.stopped()) {
            return false;
        }
        this.refusal = this.nodes.admitAt(count, site, span);
        return this.refusal === null;
    }

    capacity(this: mut<Reports>, span: Span): boolean {
        if (this.stopped()) {
            return false;
        }
        this.refusal = this.nodes.capacity(1, Charge.at(span, chargeFunction));
        return false;
    }

    lexical(this: mut<Reports>, code: DiagnosticCode, span: Span): boolean {
        if (this.stopped()) {
            return false;
        }
        return this.report(Finding.plain(code, span, null));
    }

    report(this: mut<Reports>, finding: owned<Finding>): boolean {
        if (this.stopped() || this.priorNodes !== null) {
            return false;
        }
        if (finding.span.key().language()) {
            throw new Error("Finding in the source of the language");
        }
        const site = this.made.site(finding.span);
        // An outer trial can discard its whole prefix. A nested check still needs its own findings.
        if (this.flowDepth === 0) {
            this.refusal = this.diagnostics.admitDiagnostic(finding.code(), finding.span);
            if (this.refusal !== null) {
                return false;
            }
        }
        appendRow(this.findings, move(finding).shown(site));
        return true;
    }

    // Whether one of these findings says the same about the same `code`. Two texts can have the same mistake.
    private repeated(kept: IdList<Finding>, finding: Finding): boolean {
        for (let i = kept.count(); i > 0; i -= 1) {
            const other = rowAt(this.findings, kept.at(i - 1).position);
            if (compareSpans(other.site, finding.site) !== 0) {
                return false;
            }
            if (other.code().priority === finding.code().priority && this.made.alike(other.span, finding.span)) {
                return true;
            }
        }
        return false;
    }

    rejection(lines: SourceIndex): Diagnostics {
        if (this.stopped()) {
            throw new Error("Cannot publish a truncated rejection");
        }
        const order = new OrderedPositions(rowCount(this.findings), (first, second) =>
            compareFindings(rowAt(this.findings, first), rowAt(this.findings, second)),
        );
        const made = new MadePlaces(this.made);
        let items = createList<Diagnostic>();
        let kept = new IdList<Finding>();
        for (let index: uint32 = 0; index < order.count(); index += 1) {
            const finding = rowAt(this.findings, order.at(index));
            if (this.repeated(kept, finding)) {
                continue;
            }
            kept.append(new Id<Finding>(order.at(index)));
            const slot = finding.requestPosition();
            if (slot === null) {
                appendRow(items, new Diagnostic(finding, lines, made, null));
            } else {
                if (this.requests === null) {
                    throw new Error("Missing specialization chain");
                }
                appendRow(items, new Diagnostic(finding, lines, made, rowAt(this.requests, slot)));
            }
        }
        return new Diagnostics(move(items));
    }
}
