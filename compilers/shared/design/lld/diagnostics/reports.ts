/** [lld]
 * Data and work: Charge, retain, commit and discard findings. Sort by source order, position and priority
 * Excludes: undoing real work spent by a failed candidate
 */

import { design } from "../design.js";
import type { Dimension } from "../platform/vocabulary.js";
import { type mut, type owned, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import { type Catalog } from "../source/catalog.js";
import { EvaluationLimits, type ProjectLimits } from "../source/limits.js";
import { type Span } from "../source/span.js";
import { type Activity } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import { Counter } from "./counter.js";
import { Diagnostics } from "./diagnostics.js";
import { Finding } from "./finding.js";
import { LimitIssue } from "./refusal.js";
import type { SourceIndex } from "./location.js";
import type { InputCause } from "./input.js";
import { type Application, type MadeText } from "./made.js";

export const maximumNesting: uint32 = 128;

export class TrialFindings {
    readonly count: uint32;
    readonly depth: uint32;

    constructor(count: uint32, depth: uint32) {
        design();
    }
}

export class Reports {
    inspecting: boolean;
    beginTrial(this: mut<Reports>): TrialFindings {
        design();
    }

    discardTrial(this: mut<Reports>, mark: TrialFindings): boolean {
        design();
    }

    withdraw(this: mut<Reports>, mark: uint32, kept: mut<List<Finding>>): void {
        design();
    }

    beginFlow(this: mut<Reports>): uint32 {
        design();
    }

    discardFlow(this: mut<Reports>, mark: uint32): void {
        design();
    }

    commitFlow(this: mut<Reports>, mark: uint32): boolean {
        design();
    }

    constructor(limits: ProjectLimits, work: owned<Counter>) {
        design();
    }

    standIn(this: mut<Reports>, place: Span): void {
        design();
    }

    continueBytes(this: mut<Reports>, bytes: owned<Counter>): void {
        design();
    }

    admitText(this: mut<Reports>, count: uint32, site: Span): boolean {
        design();
    }

    addText(this: mut<Reports>, number: uint32, text: owned<MadeText>): void {
        design();
    }

    evaluation(): EvaluationLimits {
        design();
    }
    mostInstances(): uint32 {
        design();
    }

    exhausted(this: mut<Reports>, issue: owned<LimitIssue>): void {
        design();
    }

    stopped(): boolean {
        design();
    }

    suspend(this: mut<Reports>): boolean {
        design();
    }

    trying(): boolean {
        design();
    }

    resume(this: mut<Reports>): void {
        design();
    }

    latestCode(): DiagnosticCode {
        design();
    }

    causeAt(position: uint32, lines: SourceIndex, read: (span: Span) => string | null): InputCause {
        design();
    }

    spanAt(position: uint32): Span {
        design();
    }
    codeAt(position: uint32): DiagnosticCode {
        design();
    }

    refusedDimension(): Dimension | null {
        design();
    }

    hasErrors(): boolean {
        design();
    }
    findingCount(): uint32 {
        design();
    }

    /** [lld] Attach the use chain to the first finding of this calculation. */
    attachApplications(this: mut<Reports>, first: uint32, calls: owned<List<Application>>): void {
        design();
    }

    attachRequests(this: mut<Reports>, first: uint32, sites: owned<List<Span>>): boolean {
        design();
    }

    beginSyntaxTrial(this: mut<Reports>): void {
        design();
    }

    commitSyntaxTrial(this: mut<Reports>): void {
        design();
    }

    discardSyntaxTrial(this: mut<Reports>): void {
        design();
    }

    nodeCount(): uint32 {
        design();
    }
    errorCount(): uint32 {
        design();
    }
    limit(this: owned<Reports>, catalog: Catalog): LimitIssue {
        design();
    }

    takeInstance(this: mut<Reports>): boolean {
        design();
    }

    instanceLimit(this: mut<Reports>, site: Span, requests: List<Span>): void {
        design();
    }

    beginSearch(this: mut<Reports>, prior: uint32): void {
        design();
    }

    endSearch(this: mut<Reports>): uint32 {
        design();
    }

    refusedRows(this: mut<Reports>, count: uint32): LimitIssue | null {
        design();
    }

    spend(this: mut<Reports>, count: uint32): boolean {
        design();
    }

    admitWork(this: mut<Reports>, site: Activity, count: uint32, span: Span): boolean {
        design();
    }

    canNest(active: uint32): boolean {
        design();
    }

    checkDepth(this: mut<Reports>, operation: Activity, active: uint32, span: Span): boolean {
        design();
    }

    textDepthLimit(this: mut<Reports>, active: uint32, span: Span, calls: owned<List<Application>>): boolean {
        design();
    }

    enter(this: mut<Reports>, operation: Activity, active: uint32, span: Span): boolean {
        design();
    }

    admitNodes(this: mut<Reports>, site: Activity, count: uint32, span: Span): boolean {
        design();
    }

    capacity(this: mut<Reports>, span: Span): boolean {
        design();
    }

    lexical(this: mut<Reports>, code: DiagnosticCode, span: Span): boolean {
        design();
    }

    report(this: mut<Reports>, finding: owned<Finding>): boolean {
        design();
    }

    rejection(lines: SourceIndex): Diagnostics {
        design();
    }
}
