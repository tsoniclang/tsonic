import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Uint32Vector, zeros } from "../../src/base/identity/uint32-vector.js";
import type { Body } from "../../src/core/bodies/body.js";
import { type BodyId, ClosureKey, InstanceKey } from "../../src/core/storage/key.js";
import { OperationRow } from "../../src/core/operations/operation.js";
import { FieldStep, Place } from "../../src/core/storage/place.js";
import {
    type Action,
    type ActionId,
    ByFlag,
    type Flag,
    type FlagChange,
    Install,
    type LivePlace,
    Lose,
    type Release,
    RunEnd,
    type ScopeExit,
    Select,
    FailedEnd,
    type Work,
    Finalizer,
    Possible,
    Replace,
    type Start,
    type Waiting,
    Context,
    ResumeWaiting,
} from "../../src/core/bodies/release.js";
import { Edge } from "../../src/core/bodies/edge.js";
import { ClosingBody, Raising, Returning, Value } from "../../src/core/bodies/ways.js";
import { Groups } from "../../src/verify/releases/routes.js";
import { dutyPlain } from "../../src/verify/state/evidence.js";
import type { Step } from "../../src/core/storage/place.js";
import { Run, type BodyPool } from "../../src/core/storage/run.js";
import { Slot } from "../../src/core/storage/slot.js";
import type { Facts, OperationFacts, Verified } from "../../src/core/bodies/verified.js";
import { Counter } from "../../src/diagnostics/counter.js";
import type { Diagnostics } from "../../src/diagnostics/diagnostics.js";
import { diagnosticCode } from "../../src/diagnostics/detail.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Location } from "../../src/diagnostics/location.js";
import { Reports } from "../../src/diagnostics/reports.js";
import {
    type borrow,
    Error,
    is,
    move,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../src/platform/list.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { askEffects, Course } from "../../src/verify/effects/course.js";
import {
    type Bodies,
    type EffectId,
    type Effects,
    Escaped,
    solve,
    Summaries,
} from "../../src/verify/effects/effects.js";
import { Handover } from "../../src/verify/releases/handover.js";
import { Demands, instanceOwner, ownerOf } from "../../src/verify/places/demands.js";
import { link, scan } from "../../src/verify/checks/scan.js";
import { Threads } from "../../src/verify/obligations/threads.js";
import { verify } from "../../src/verify/checks/verify.js";
import { ClosureBuild } from "../../src/core/operations/build.js";
import { Facts as FlowFacts } from "../../src/flow/facts.js";
import type { Region } from "../../src/flow/regions.js";
import { Suppliers } from "../../src/verify/effects/suppliers.js";
import { Ledger } from "../../src/verify/places/access.js";
import { Records } from "../../src/verify/places/records.js";
import { pooled } from "../../src/verify/places/supply.js";
import { enclosed } from "../../src/verify/releases/retention.js";
import type { Support, SupportId } from "../../src/verify/state/supports.js";
import { Answers, type Types } from "./model.tsonic.js";

// Checks a body and answers what the check has found.
function createReports(work: uint32): Reports {
    const most: uint32 = 0xffff_ffff;
    const limits = new ProjectLimits(
        new SourceLimits(most, most, most, most),
        new AnalysisLimits(128, work, most),
        new EvaluationLimits(most, most, most),
    );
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
        if (number === 0) {
            return new Escaped(false, false);
        }
        const evidence = new Answers("", this.types, "");
        return scan(new Course(rowAt(this.bodies, number - 1), effects, evidence, askEffects), reports);
    }
}

export function createSummaries(instances: uint32, types: Types): origins<Given, types> {
    return new Given(instances, types);
}
export function declare(given: mut<Given>, completes: boolean, contained: boolean): void {
    given.summaries.effects.declare(completes, contained);
}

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
    if (effects === null) {
        throw new Error("Stopped during the effects");
    }
    return move(effects);
}

export function instanceFails(effects: Effects, instance: uint32): boolean {
    return effects.fails(new Id<InstanceKey>(instance));
}

// The result of one body.
export class Answer {
    readonly verified: Verified | null;
    readonly findings: Diagnostics | null;
    readonly stopped: boolean;
    readonly edges: Groups<ScopeExit>;
    readonly plain: Uint32Vector;

    constructor(
        verified: owned<Verified | null>,
        findings: owned<Diagnostics | null>,
        stopped: boolean,
        evidence: Answers,
    ) {
        let edges = new Groups<ScopeExit>(verified === null ? 0 : verified.body.scopeCount());
        let plain = zeros(verified === null ? 0 : verified.body.slotCount());
        if (verified !== null) {
            for (let i: uint32 = 0; i < verified.exitCount(); i += 1) {
                const id = new Id<ScopeExit>(i);
                const exit = verified.exit(id);
                if (is<Edge | FailedEnd>(verified.start(exit.start).site)) {
                    edges.add(exit.scope.position, id);
                }
            }
            for (let i: uint32 = 0; i < verified.body.slotCount(); i += 1) {
                const slot = verified.body.slot(new Id<Slot>(i));
                if (evidence.duty(slot.type).same(dutyPlain)) {
                    plain.replace(i, 1);
                }
            }
        }
        this.plain = move(plain);
        this.edges = move(edges);
        this.verified = move(verified);
        this.findings = move(findings);
        this.stopped = stopped;
    }
}

// Exercise the two loan queries directly. Normal dispatch handles a copy before pooling and checks handover before retention.
export function checkProducer(body: Body, effects: Effects, evidence: Answers): void {
    const course = new Course(body, effects, evidence, askEffects);
    const records = new Records(body, evidence, course.judges(), null);
    const suppliers = new Suppliers(body.rows, course.fillers);
    let ledger = new Ledger(course, records, suppliers);
    const held = new FlowFacts<Region, Support>();
    const operation = new Id<OperationRow>(0);
    const row = body.rows.operations.at(operation).operation;
    if (is<ClosureBuild>(row)) {
        let demands = new Demands();
        let threads = new Threads();
        let handover = new Handover(instanceOwner(new Id<InstanceKey>(0)), demands, threads, null);
        enclosed(handover, ledger, held, row, operation);
    } else {
        let loans = createList<SupportId>();
        pooled(ledger, held, course.inputs.of(operation), row, loans);
    }
}

export function check(body: owned<Body>, effects: Effects, evidence: Answers, work: uint32): Answer {
    let reports = createReports(work);
    let demands = new Demands();
    let threads = new Threads();
    let handover = new Handover(instanceOwner(new Id<InstanceKey>(0)), demands, threads, null);
    const verified = verify(move(body), effects, evidence, handover, reports);
    const whole = demands.solve(reports) && threads.solve(reports);
    const stopped = reports.stopped();
    const findings = stopped || !reports.hasErrors() ? null : reports.rejection(evidence);
    if (!whole) {
        return new Answer(null, move(findings), stopped, evidence);
    }
    return new Answer(move(verified), move(findings), stopped, evidence);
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

export function createGroup(): Group {
    return new Group();
}

// The body of an instance, or of a closure.
export function include(group: mut<Group>, body: owned<Body>, id: BodyId, effects: Effects, evidence: Answers): void {
    let handover = new Handover(ownerOf(id), group.demands, group.threads, null);
    const verified = verify(move(body), effects, evidence, handover, group.reports);
}

export function instanceAt(position: uint32): BodyId {
    return new Id<InstanceKey>(position);
}
export function closureAt(position: uint32): BodyId {
    return new Id<ClosureKey>(position);
}

export function answersFor(text: string, types: Types, role: string): origins<Answers, types> {
    return new Answers(text, types, role);
}

// SEND01 at the site if the body turns out to be tied to its thread.
export function need(group: mut<Group>, evidence: Answers, position: uint32, id: BodyId): void {
    const site = evidence.at(position);
    group.threads.need(site, id);
}

export function close(group: owned<Group>, evidence: Answers): Answer {
    if (group.demands.solve(group.reports)) {
        group.threads.solve(group.reports);
    }
    const findings = group.reports.hasErrors() ? group.reports.rejection(evidence) : null;
    return new Answer(null, move(findings), false, evidence);
}

export function accepted(answer: Answer): boolean {
    return answer.verified !== null;
}
export function stopped(answer: Answer): boolean {
    return answer.stopped;
}
export function findings(answer: Answer): uint32 {
    return answer.findings === null ? 0 : rowCount(answer.findings.rows);
}

export function foundAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) {
        throw new Error("No findings");
    }
    return rowAt(answer.findings.rows, position).primary.span.start();
}

export function foundLength(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) {
        throw new Error("No findings");
    }
    const span = rowAt(answer.findings.rows, position).primary.span;
    return span.end() - span.start();
}

export function declaredLength(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) {
        throw new Error("No findings");
    }
    const related: borrow<List<Location>> = rowAt(answer.findings.rows, position).related;
    if (rowCount(related) === 0) {
        return 0;
    }
    const span = rowAt(related, 0).span;
    return span.end() - span.start();
}

export function codeAt(answer: Answer, position: uint32): string {
    if (answer.findings === null) {
        throw new Error("No findings");
    }
    return diagnosticCode(rowAt(answer.findings.rows, position).detail).name;
}

export function declaredAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) {
        throw new Error("No findings");
    }
    const related: borrow<List<Location>> = rowAt(answer.findings.rows, position).related;
    return rowCount(related) === 0 ? 0xffff_ffff : rowAt(related, 0).span.start();
}

function facts(answer: Answer): borrow<Facts, answer> {
    if (answer.verified === null) {
        throw new Error("Not verified");
    }
    return answer.verified.facts;
}

function factsAt(answer: Answer, operation: uint32): OperationFacts {
    return facts(answer).operations.at(new Id<OperationRow>(operation));
}

export function fails(answer: Answer, operation: uint32): boolean {
    return factsAt(answer, operation).outcome.fails;
}
export function completes(answer: Answer, operation: uint32): boolean {
    return factsAt(answer, operation).outcome.completes;
}

// The enumerator asks for the scope interval of each ordinary operation edge.
// Empty, close and failed-action starts have their own tests on checked rows.
export function exits(answer: Answer, scope: uint32): uint32 {
    return answer.edges.at(scope).count();
}

function exitAt(answer: Answer, scope: uint32, position: uint32): ScopeExit {
    const id = answer.edges.at(scope).at(position);
    return facts(answer).exits.at(id);
}

// A failed end has its own start. Its action belongs to the route of
// the departing operation in these hand-written traces.
function departure(answer: Answer, site: Edge | FailedEnd): uint32 {
    if (is<Edge>(site)) {
        return site.operation.position;
    }
    const rows: borrow<Facts> = facts(answer);
    for (let i: uint32 = 0; i < rows.starts.count(); i += 1) {
        const id = new Id<Start>(i);
        const origin = rows.starts.at(id).site;
        const result = rows.answers.at(id);
        if (!is<Edge>(origin) || !is<Possible>(result)) {
            continue;
        }
        let next = rows.routes.at(result.route).first;
        while (next !== null) {
            if (next.same(site.action)) {
                return origin.operation.position;
            }
            next = rows.actions.at(next).then;
        }
    }
    throw new Error("Expected a failed action on an operation route");
}

function way(site: Edge | FailedEnd): string {
    return is<Edge>(site) ? site.way.label : "released";
}

function edgeAt(answer: Answer, scope: uint32, position: uint32): Edge | FailedEnd {
    const site = facts(answer).starts.at(exitAt(answer, scope, position).start).site;
    if (!is<Edge | FailedEnd>(site)) {
        throw new Error("Expected a departure");
    }
    return site;
}

export function exitOperation(answer: Answer, scope: uint32, position: uint32): uint32 {
    return departure(answer, edgeAt(answer, scope, position));
}

export function exitWay(answer: Answer, scope: uint32, position: uint32): string {
    return way(edgeAt(answer, scope, position));
}

// The two local links of a start identify the interval for this execution.
// A close starts from the context of the suspension, before entering the close.
export function rootContext(): Context {
    return new Context(null, null);
}
export function waitingKey(current: Context): uint32 {
    return current.waiting === null ? 0 : current.waiting.position + 1;
}
export function closingKey(current: Context): uint32 {
    return current.closing === null ? 0 : current.closing.position + 1;
}

function matches(start: Start, current: Context): boolean {
    const at = new Context(start.waiting, start.closing);
    return waitingKey(at) === waitingKey(current) && closingKey(at) === closingKey(current);
}

export function exitContext(answer: Answer, scope: uint32, position: uint32): Context {
    const start = facts(answer).starts.at(exitAt(answer, scope, position).start);
    return new Context(start.waiting, start.closing);
}

// The interpreter chooses the source and the next protected statement itself.
// Follow only the matching transfer to identify the published waiting row.
export function finalizerContext(
    answer: Answer,
    operation: uint32,
    way: string,
    current: Context,
    protect: uint32,
): Context {
    const rows: borrow<Facts> = facts(answer);
    const starts = factsAt(answer, operation).starts;
    let result: Context | null = null;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = rows.pool.at(starts, i);
        const start = rows.starts.at(id);
        const site = start.site;
        if (!is<Edge>(site) || site.way.label !== way || !matches(start, current)) {
            continue;
        }
        const outcome = rows.answers.at(id);
        if (!is<Possible>(outcome)) {
            throw new Error("Missing transfer to finalizer");
        }
        let target = rows.routes.at(outcome.route).to;
        if (is<ResumeWaiting>(target)) {
            if (start.waiting === null || !target.waiting.same(start.waiting)) {
                throw new Error("Mismatched resume");
            }
            target = rows.routes.at(rows.waiting.at(target.waiting).resume).to;
        }
        if (!is<Finalizer>(target)) {
            throw new Error("Expected a finalizer");
        }
        const waiting = rows.waiting.at(target.waiting);
        if (waiting.protect.position !== protect) {
            throw new Error("Entered a different finalizer");
        }
        if (result !== null) {
            throw new Error("Duplicate transfer to finalizer");
        }
        result = new Context(target.waiting, waiting.closing);
    }
    if (result === null) {
        throw new Error("No entry to the finalizer");
    }
    return result;
}

export class Steps {
    readonly steps: IdList<Action>;

    readonly install: uint32 | null;

    constructor(steps: owned<IdList<Action>>, install: uint32 | null) {
        this.steps = move(steps);
        this.install = install;
    }
}

// An exit stops before the enclosing scope. A replacement stops at Install.
// Select arms return to the shared tail, which the enclosing list reads once.
function stepsOf(answer: Answer, first: ActionId | null, after: ActionId | null): Steps {
    let steps = new IdList<Action>();
    let next = first;
    while (next !== null && (after === null || !next.same(after))) {
        const row = facts(answer).actions.at(next);
        if (is<Install>(row.work)) {
            return new Steps(move(steps), next.position);
        }
        steps.append(next);
        next = row.then;
    }
    return new Steps(move(steps), null);
}

export function exitSteps(answer: Answer, scope: uint32, position: uint32): Steps {
    const exit = exitAt(answer, scope, position);
    return stepsOf(answer, exit.first, exit.after);
}

export function previousSteps(answer: Answer, operation: uint32, current: Context | null): Steps {
    const starts = factsAt(answer, operation).starts;
    let result: Steps | null = null;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = facts(answer).pool.at(starts, i);
        const start = facts(answer).starts.at(id);
        if (!is<Replace>(start.site)) {
            continue;
        }
        if (current !== null && !matches(start, current)) {
            continue;
        }
        const outcome = facts(answer).answers.at(id);
        if (!is<Possible>(outcome)) {
            continue;
        }
        if (result !== null) {
            throw new Error("Ambiguous replacement");
        }
        result = stepsOf(answer, facts(answer).routes.at(outcome.route).first, null);
    }
    if (result === null) {
        throw new Error("No possible replacement");
    }
    return move(result);
}

export function installation(steps: Steps): uint32 {
    if (steps.install === null) {
        throw new Error("Replacement without installation");
    }
    return steps.install;
}

export function waitCount(answer: Answer, protect: uint32): uint32 {
    return factsAt(answer, protect).continuations.count;
}
function waitId(answer: Answer, protect: uint32, position: uint32): Id<Waiting> {
    return facts(answer).pool.at(factsAt(answer, protect).continuations, position);
}

function waitEdge(answer: Answer, protect: uint32, position: uint32): Edge | FailedEnd {
    const id = waitId(answer, protect, position);
    const rows: borrow<Facts> = facts(answer);
    for (let i: uint32 = 0; i < rows.starts.count(); i += 1) {
        const start = new Id<Start>(i);
        const site = rows.starts.at(start).site;
        const result = rows.answers.at(start);
        if (!is<Edge | FailedEnd>(site) || !is<Possible>(result)) {
            continue;
        }
        const dest = rows.routes.at(result.route).to;
        if (is<Finalizer>(dest) && dest.waiting.same(id)) {
            return site;
        }
    }
    throw new Error("No edge enters the waiting finalizer");
}

export function waitOperation(answer: Answer, protect: uint32, position: uint32): uint32 {
    return departure(answer, waitEdge(answer, protect, position));
}
export function waitWay(answer: Answer, protect: uint32, position: uint32): string {
    return way(waitEdge(answer, protect, position));
}
export function waitSlot(answer: Answer, protect: uint32, position: uint32): uint32 {
    const reason = facts(answer).waiting.at(waitId(answer, protect, position)).reason;
    if (is<Returning>(reason) && is<Value>(reason.result)) {
        return reason.result.slot.position + 1;
    }
    if (is<Raising>(reason)) {
        return reason.error.position + 1;
    }
    if (is<ClosingBody>(reason) && reason.error !== null) {
        return reason.error.position + 1;
    }
    return 0;
}
// What lives across a suspension.
export function liveCount(answer: Answer, operation: uint32): uint32 {
    return factsAt(answer, operation).live.count;
}
function liveAt(answer: Answer, operation: uint32, position: uint32): LivePlace {
    return facts(answer).live.at(facts(answer).pool.at(factsAt(answer, operation).live, position));
}
export function liveOwner(answer: Answer, operation: uint32, position: uint32): boolean {
    return liveAt(answer, operation, position).owner;
}
export function liveSlot(answer: Answer, operation: uint32, position: uint32): uint32 {
    if (answer.verified === null) {
        throw new Error("Not verified");
    }
    const root = answer.verified.body.rows.places.at(liveAt(answer, operation, position).place).root;
    if (!is<Id<Slot>>(root)) {
        throw new Error("Not a slot");
    }
    return root.position;
}
export function stepCount(steps: Steps): uint32 {
    return steps.steps.count();
}
export function stepAction(steps: Steps, position: uint32): uint32 {
    return steps.steps.at(position).position;
}

function work(answer: Answer, steps: Steps, position: uint32): Work {
    return facts(answer).actions.at(steps.steps.at(position)).work;
}

function either(answer: Answer, steps: Steps, position: uint32): Select {
    const row = work(answer, steps, position);
    if (!is<Select>(row)) {
        throw new Error("Not a choice");
    }
    return row;
}

function release(answer: Answer, steps: Steps, position: uint32): Release {
    const row = work(answer, steps, position);
    if (!is<RunEnd>(row)) {
        throw new Error("Not a release");
    }
    return facts(answer).releases.at(row.step);
}

export function isEither(answer: Answer, steps: Steps, position: uint32): boolean {
    return is<Select>(work(answer, steps, position));
}
export function firstSteps(answer: Answer, steps: Steps, position: uint32): Steps {
    return stepsOf(answer, either(answer, steps, position).yes, null);
}
export function secondSteps(answer: Answer, steps: Steps, position: uint32): Steps {
    return stepsOf(answer, either(answer, steps, position).no, null);
}
export function isPlain(answer: Answer, steps: Steps, position: uint32): boolean {
    const row = work(answer, steps, position);
    if (is<Lose>(row) && is<Value>(row.result)) {
        return answer.plain.at(row.result.slot.position) !== 0;
    }
    return release(answer, steps, position).plain;
}

export function stepFlag(answer: Answer, steps: Steps, position: uint32): uint32 | null {
    const row = work(answer, steps, position);
    if (is<Select>(row)) {
        return row.flag.position;
    }
    if (!is<RunEnd>(row)) {
        return null;
    }
    const when = facts(answer).releases.at(row.step).when;
    return is<ByFlag>(when) ? when.flag.position : null;
}

function released(answer: Answer, steps: Steps, position: uint32): Place {
    if (answer.verified === null) {
        throw new Error("Not verified");
    }
    const row = work(answer, steps, position);
    if (is<Lose>(row) && is<Value>(row.result)) {
        return new Place(row.result.slot, new Run<Step, BodyPool>(0, 0), row.result.type);
    }
    return answer.verified.body.rows.places.at(release(answer, steps, position).place);
}
export function releasedSlot(answer: Answer, steps: Steps, position: uint32): uint32 {
    const root = released(answer, steps, position).root;
    if (!is<Id<Slot>>(root)) {
        throw new Error("Not a slot");
    }
    return root.position;
}

export function releasedDepth(answer: Answer, steps: Steps, position: uint32): uint32 {
    return released(answer, steps, position).steps.count;
}

export function releasedField(answer: Answer, steps: Steps, position: uint32, depth: uint32): uint32 {
    const place = released(answer, steps, position);
    if (answer.verified === null) {
        throw new Error("Not verified");
    }
    const step = answer.verified.body.rows.steps.at(answer.verified.body.rows.pool.at(place.steps, depth));
    if (!is<FieldStep>(step)) {
        throw new Error("Not a field");
    }
    return step.position;
}

export function flags(answer: Answer): uint32 {
    return facts(answer).flags.count();
}
function flagAt(answer: Answer, flag: uint32): Flag {
    return facts(answer).flags.at(new Id<Flag>(flag));
}
export function flagScope(answer: Answer, flag: uint32): uint32 {
    return flagAt(answer, flag).scope.position;
}
export function flagStart(answer: Answer, flag: uint32): boolean {
    return flagAt(answer, flag).start;
}

function changeAt(answer: Answer, flag: uint32, set: boolean, position: uint32): FlagChange {
    const changes = flagAt(answer, flag).changes;
    let index: uint32 = 0;
    for (let i: uint32 = 0; i < changes.count; i += 1) {
        const row = facts(answer).changes.at(facts(answer).pool.at(changes, i));
        if (row.value !== set) {
            continue;
        }
        if (index === position) {
            return row;
        }
        index += 1;
    }
    throw new Error("Missing change of flag");
}

export function changeCount(answer: Answer, flag: uint32, set: boolean): uint32 {
    const changes = flagAt(answer, flag).changes;
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < changes.count; i += 1) {
        if (facts(answer).changes.at(facts(answer).pool.at(changes, i)).value === set) {
            count += 1;
        }
    }
    return count;
}

export function changeContext(answer: Answer, flag: uint32, set: boolean, position: uint32): Context | null {
    const at = changeAt(answer, flag, set, position).at;
    if (is<Id<Action>>(at)) {
        return null;
    }
    const start = facts(answer).starts.at(at);
    return new Context(start.waiting, start.closing);
}

export function changeOperation(answer: Answer, flag: uint32, set: boolean, position: uint32): uint32 {
    const at = changeAt(answer, flag, set, position).at;
    if (is<Id<Action>>(at)) {
        return at.position;
    }
    const site = facts(answer).starts.at(at).site;
    if (!is<Edge>(site)) {
        throw new Error("Expected change at an edge");
    }
    return site.operation.position;
}

export function changeWay(answer: Answer, flag: uint32, set: boolean, position: uint32): string {
    const at = changeAt(answer, flag, set, position).at;
    if (is<Id<Action>>(at)) {
        return is<Install>(facts(answer).actions.at(at).work) ? "install" : "end";
    }
    const site = facts(answer).starts.at(at).site;
    if (!is<Edge>(site)) {
        throw new Error("Expected change at an edge");
    }
    return site.way.label;
}
export function changeUnless(answer: Answer, flag: uint32, set: boolean, position: uint32): uint32 | null {
    const unless = changeAt(answer, flag, set, position).unless;
    return unless === null ? null : unless.position;
}
