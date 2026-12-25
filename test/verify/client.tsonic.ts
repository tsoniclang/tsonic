import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Uint32Vector, zeros } from "../../src/base/identity/uint32-vector.js";
import type { Body } from "../../src/core/bodies/body.js";
import { type BodyId, ClosureKey, InstanceKey } from "../../src/core/storage/key.js";
import type { ScopeMark } from "../../src/core/storage/marks.js";
import { OperationRow } from "../../src/core/operations/operation.js";
import { FieldStep, Place } from "../../src/core/storage/place.js";
import { ByFlag, type Continuation, Either, type Flag, type FlagChange, type LivePlace, Release, type ReleaseListId,
    type ReleaseStep, type ScopeExit } from "../../src/core/bodies/release.js";
import { Run } from "../../src/core/storage/run.js";
import { Slot } from "../../src/core/storage/slot.js";
import type { Facts, OperationFacts, Verified } from "../../src/core/bodies/verified.js";
import { Counter } from "../../src/diagnostics/counter.js";
import type { Diagnostics } from "../../src/diagnostics/diagnostics.js";
import { diagnosticCode } from "../../src/diagnostics/detail.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Location } from "../../src/diagnostics/location.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { type borrow, Error, is, move, type mut, type origins, type owned, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../src/platform/list.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { askEffects, Course } from "../../src/verify/effects/course.js";
import { type Bodies, type EffectId, type Effects, Escaped, solve, Summaries } from "../../src/verify/effects/effects.js";
import { Handover } from "../../src/verify/releases/handover.js";
import { Demands, instanceOwner, ownerOf } from "../../src/verify/places/demands.js";
import { link, scan } from "../../src/verify/checks/scan.js";
import { Threads } from "../../src/verify/obligations/threads.js";
import { verify } from "../../src/verify/checks/verify.js";
import { Answers, type Types } from "./model.tsonic.js";

// Checks a body and answers what the check has found.
function createReports(work: uint32): Reports {
    const most: uint32 = 0xffff_ffff;
    const limits = new ProjectLimits(new SourceLimits(most, most, most, most), new AnalysisLimits(128, work, most),
        new EvaluationLimits(most, most, most));
    return new Reports(limits, new Counter(budgetWork, work));
}

// Effects. Each instance is declared, and then gets its body. One without a body does nothing.
class Given implements Bodies {
    summaries: Summaries;
    bodies: List<Body>;
    rows: Uint32Vector;
    private readonly types: borrow<Types, types>;

    constructor(instances: uint32, types: Types) {
        this.summaries = new Summaries(instances);
        this.bodies = createList<Body>();
        this.rows = zeros(instances);
        this.types = types;
    }

    walk(effects: Effects, row: EffectId, reports: mut<Reports>): Escaped | null {
        const number: uint32 = row.position < this.rows.count() ? this.rows.at(row.position) : 0;
        if (number === 0) return new Escaped(false, false);
        const evidence = new Answers("", this.types, "");
        return scan(new Course(rowAt(this.bodies, number - 1), effects, evidence, askEffects), reports);
    }
}

export function createSummaries(instances: uint32, types: Types): origins<Given, types> { return new Given(instances, types); }
export function declare(given: mut<Given>, completes: boolean, contained: boolean): void { given.summaries.effects.declare(completes, contained); }

export function giveBody(given: mut<Given>, instance: uint32, body: owned<Body>, types: Types): void {
    link(given.summaries, new Id<InstanceKey>(instance), body, new Answers("", types, ""));
    appendRow(given.bodies, move(body));
    given.rows.replace(instance, rowCount(given.bodies));
}

export function solveAll(given: owned<Given>): Effects {
    let reports = createReports(0xffff_ffff);
    const spent = new Summaries(0);
    const known = move(given.summaries);
    given.summaries = move(spent);
    const effects = solve(move(known), given, reports);
    if (effects === null) throw new Error("Stopped during the effects");
    return move(effects);
}

export function instanceFails(effects: Effects, instance: uint32): boolean { return effects.fails(new Id<InstanceKey>(instance)); }

// The result of one body.
export class Answer {
    readonly verified: Verified | null;
    readonly findings: Diagnostics | null;
    readonly stopped: boolean;

    constructor(verified: owned<Verified | null>, findings: owned<Diagnostics | null>, stopped: boolean) {
        this.verified = move(verified);
        this.findings = move(findings);
        this.stopped = stopped;
    }
}

export function check(body: owned<Body>, effects: Effects, types: Types, role: string, work: uint32, text: string): Answer {
    let reports = createReports(work);
    let demands = new Demands();
    let threads = new Threads();
    let handover = new Handover(instanceOwner(new Id<InstanceKey>(0)), demands, threads, null);
    const verified = verify(move(body), effects, new Answers(text, types, role), handover, reports);
    const whole = demands.solve(reports) && threads.solve(reports);
    const stopped = reports.stopped();
    const findings = stopped || !reports.hasErrors() ? null : reports.rejection(new Answers(text, types, role));
    if (!whole) return new Answer(null, move(findings), stopped);
    return new Answer(move(verified), move(findings), stopped);
}

// Several bodies that call each other.
export class Group {
    reports: Reports;
    demands: Demands;
    threads: Threads;

    constructor() {
        this.reports = createReports(0xffff_ffff);
        this.demands = new Demands();
        this.threads = new Threads();
    }
}

export function createGroup(): Group { return new Group(); }

// The body of an instance, or of a closure.
export function include(group: mut<Group>, body: owned<Body>, id: BodyId, effects: Effects, evidence: Answers): void {
    let handover = new Handover(ownerOf(id), group.demands, group.threads, null);
    const verified = verify(move(body), effects, evidence, handover, group.reports);
}

export function instanceAt(position: uint32): BodyId { return new Id<InstanceKey>(position); }
export function closureAt(position: uint32): BodyId { return new Id<ClosureKey>(position); }

export function answersFor(text: string, types: Types, role: string): origins<Answers, types> { return new Answers(text, types, role); }

// SEND01 at the site if the body turns out to be tied to its thread.
export function need(group: mut<Group>, evidence: Answers, position: uint32, id: BodyId): void {
    const site = evidence.at(position);
    group.threads.need(site, id);
}

export function close(group: owned<Group>, evidence: Answers): Answer {
    if (group.demands.solve(group.reports)) group.threads.solve(group.reports);
    const findings = group.reports.hasErrors() ? group.reports.rejection(evidence) : null;
    return new Answer(null, move(findings), false);
}

export function accepted(answer: Answer): boolean { return answer.verified !== null; }
export function stopped(answer: Answer): boolean { return answer.stopped; }
export function findings(answer: Answer): uint32 { return answer.findings === null ? 0 : rowCount(answer.findings.rows); }

export function foundAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    return rowAt(answer.findings.rows, position).primary.span.start();
}

export function foundLength(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    const span = rowAt(answer.findings.rows, position).primary.span;
    return span.end() - span.start();
}

export function declaredLength(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    const related: borrow<List<Location>> = rowAt(answer.findings.rows, position).related;
    if (rowCount(related) === 0) return 0;
    const span = rowAt(related, 0).span;
    return span.end() - span.start();
}

export function codeAt(answer: Answer, position: uint32): string {
    if (answer.findings === null) throw new Error("No findings");
    return diagnosticCode(rowAt(answer.findings.rows, position).detail).name;
}

export function declaredAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    const related: borrow<List<Location>> = rowAt(answer.findings.rows, position).related;
    return rowCount(related) === 0 ? 0xffff_ffff : rowAt(related, 0).span.start();
}

function facts(answer: Answer): borrow<Facts, answer> {
    if (answer.verified === null) throw new Error("Not verified");
    return answer.verified.facts;
}

function factsAt(answer: Answer, operation: uint32): OperationFacts {
    return facts(answer).operations.at(new Id<OperationRow>(operation));
}

export function fails(answer: Answer, operation: uint32): boolean { return factsAt(answer, operation).fails; }
export function completes(answer: Answer, operation: uint32): boolean { return factsAt(answer, operation).completes; }
export function exits(answer: Answer, scope: uint32): uint32 { return facts(answer).scopes.at(new Id<ScopeMark>(scope)).count; }

function exitAt(answer: Answer, scope: uint32, position: uint32): ScopeExit {
    const run = facts(answer).scopes.at(new Id<ScopeMark>(scope));
    return facts(answer).exits.at(facts(answer).pool.at(run, position));
}

export function exitOperation(answer: Answer, scope: uint32, position: uint32): uint32 {
    return exitAt(answer, scope, position).edge.operation.position;
}

export function exitWay(answer: Answer, scope: uint32, position: uint32): string {
    return exitAt(answer, scope, position).edge.way.label;
}

// The steps of a list of releases.
export class Steps {
    readonly steps: IdList<ReleaseStep>;

    constructor(steps: owned<IdList<ReleaseStep>>) { this.steps = move(steps); }
}

function stepsOf(answer: Answer, list: ReleaseListId | null): Steps {
    let steps = new IdList<ReleaseStep>();
    let next = list;
    while (next !== null) {
        const row = facts(answer).lists.at(next);
        steps.append(row.step);
        next = row.rest;
    }
    return new Steps(move(steps));
}

export function exitSteps(answer: Answer, scope: uint32, position: uint32): Steps { return stepsOf(answer, exitAt(answer, scope, position).releases); }
export function previousSteps(answer: Answer, operation: uint32): Steps { return stepsOf(answer, factsAt(answer, operation).previous); }
// What waits for the finalizer of a protected region. The slot is one more than its number, or zero.
export function waitCount(answer: Answer, protect: uint32): uint32 { return factsAt(answer, protect).continuations.count; }
function waitAt(answer: Answer, protect: uint32, position: uint32): Continuation {
    return facts(answer).continuations.at(facts(answer).pool.at(factsAt(answer, protect).continuations, position));
}
export function waitOperation(answer: Answer, protect: uint32, position: uint32): uint32 { return waitAt(answer, protect, position).edge.operation.position; }
export function waitWay(answer: Answer, protect: uint32, position: uint32): string { return waitAt(answer, protect, position).edge.way.label; }
export function waitSlot(answer: Answer, protect: uint32, position: uint32): uint32 {
    const slot = waitAt(answer, protect, position).value;
    return slot === null ? 0 : slot.position + 1;
}
// What lives across a suspension.
export function liveCount(answer: Answer, operation: uint32): uint32 { return factsAt(answer, operation).live.count; }
function liveAt(answer: Answer, operation: uint32, position: uint32): LivePlace {
    return facts(answer).live.at(facts(answer).pool.at(factsAt(answer, operation).live, position));
}
export function liveOwner(answer: Answer, operation: uint32, position: uint32): boolean { return liveAt(answer, operation, position).owner; }
export function liveSlot(answer: Answer, operation: uint32, position: uint32): uint32 {
    if (answer.verified === null) throw new Error("Not verified");
    const root = answer.verified.body.rows.places.at(liveAt(answer, operation, position).place).root;
    if (!is<Id<Slot>>(root)) throw new Error("Not a slot");
    return root.position;
}
export function stepCount(steps: Steps): uint32 { return steps.steps.count(); }

function releaseStep(answer: Answer, steps: Steps, position: uint32): ReleaseStep {
    return facts(answer).releases.at(steps.steps.at(position));
}

function either(answer: Answer, steps: Steps, position: uint32): Either {
    const row = releaseStep(answer, steps, position);
    if (!is<Either>(row)) throw new Error("Not a choice");
    return row;
}

function release(answer: Answer, steps: Steps, position: uint32): Release {
    const row = releaseStep(answer, steps, position);
    if (!is<Release>(row)) throw new Error("Not a release");
    return row;
}

export function isEither(answer: Answer, steps: Steps, position: uint32): boolean { return is<Either>(releaseStep(answer, steps, position)); }
export function firstSteps(answer: Answer, steps: Steps, position: uint32): Steps { return stepsOf(answer, either(answer, steps, position).first); }
export function secondSteps(answer: Answer, steps: Steps, position: uint32): Steps { return stepsOf(answer, either(answer, steps, position).second); }
export function isPlain(answer: Answer, steps: Steps, position: uint32): boolean { return release(answer, steps, position).plain; }

// Null for a release without a condition.
export function stepFlag(answer: Answer, steps: Steps, position: uint32): uint32 | null {
    if (isEither(answer, steps, position)) return either(answer, steps, position).flag.position;
    const when = release(answer, steps, position).when;
    return is<ByFlag>(when) ? when.flag.position : null;
}

function released(answer: Answer, steps: Steps, position: uint32): Place {
    if (answer.verified === null) throw new Error("Not verified");
    return answer.verified.body.rows.places.at(release(answer, steps, position).place);
}

export function releasedSlot(answer: Answer, steps: Steps, position: uint32): uint32 {
    const root = released(answer, steps, position).root;
    if (!is<Id<Slot>>(root)) throw new Error("Not a slot");
    return root.position;
}

export function releasedDepth(answer: Answer, steps: Steps, position: uint32): uint32 { return released(answer, steps, position).steps.count; }

export function releasedField(answer: Answer, steps: Steps, position: uint32, depth: uint32): uint32 {
    const place = released(answer, steps, position);
    if (answer.verified === null) throw new Error("Not verified");
    const step = answer.verified.body.rows.steps.at(answer.verified.body.rows.pool.at(place.steps, depth));
    if (!is<FieldStep>(step)) throw new Error("Not a field");
    return step.position;
}

export function flags(answer: Answer): uint32 { return facts(answer).flags.count(); }
function flagAt(answer: Answer, flag: uint32): Flag { return facts(answer).flags.at(new Id<Flag>(flag)); }
export function flagScope(answer: Answer, flag: uint32): uint32 { return flagAt(answer, flag).scope.position; }
export function flagStart(answer: Answer, flag: uint32): boolean { return flagAt(answer, flag).start; }

function changesOf(answer: Answer, flag: uint32, set: boolean): Run<FlagChange> {
    const row = flagAt(answer, flag);
    return set ? row.set : row.clear;
}

function changeAt(answer: Answer, flag: uint32, set: boolean, position: uint32): FlagChange {
    return facts(answer).changes.at(facts(answer).pool.at(changesOf(answer, flag, set), position));
}

export function changeCount(answer: Answer, flag: uint32, set: boolean): uint32 { return changesOf(answer, flag, set).count; }

export function changeOperation(answer: Answer, flag: uint32, set: boolean, position: uint32): uint32 {
    return changeAt(answer, flag, set, position).edge.operation.position;
}

export function changeWay(answer: Answer, flag: uint32, set: boolean, position: uint32): string {
    return changeAt(answer, flag, set, position).edge.way.label;
}

export function changeUnless(answer: Answer, flag: uint32, set: boolean, position: uint32): uint32 | null {
    const unless = changeAt(answer, flag, set, position).unless;
    return unless === null ? null : unless.position;
}
