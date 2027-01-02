import { IdList } from "../../../base/identity/list.js";
import type { TypeRow } from "../../../types/rows/type-rows.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { TemplateTypes } from "../../../core/bodies/body.js";
import type { BodyList } from "../../rows/body-list.js";
import { Id } from "../../../base/identity/id.js";
import {
    type BodyId,
    InstanceKey,
    type ExternalKey,
    type ClosureKey,
    RequirementKey,
} from "../../../core/storage/key.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import {
    BindingRef,
    ExpressionRef,
    StatementRef,
    type Occurrence,
    type ScopeRef,
    samePoint,
    sameNode,
    Suspend,
    Resume,
    Point,
} from "../../../core/bodies/structure.js";
import {
    Call as Invoke,
    Start,
    Scalar,
    Interpolate,
    Projection,
    ThroughLoan,
} from "../../../core/bodies/expressions.js";
import { MachineTarget } from "../../../core/operations/machine.js";
import {
    is,
    move,
    Error,
    type ImplicitlyCopyable,
    type mut,
    type uint32,
    type borrow,
} from "../../../platform/core.js";
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import {
    type PublishedExpression,
    type Signature,
    Callable,
    Declared,
    DispatchSlot,
    Host,
    type Invocation,
    type SelectedBody,
    type Signal,
    signalCompleted,
    signalFailed,
    signalYes,
    signalNo,
    signalClosed,
    signalExhausted,
    signalLeft,
    type Target,
} from "../control/bodies.js";
import {
    Action,
    components,
    sameSite,
    StepRef,
    type Cleanup,
    type Arrive,
    EndOffer,
    EndValue,
    EndRange,
    Install,
    ReleaseStorage,
    type General,
    type End,
} from "../control/cleanup.js";
import {
    type Outcome,
    type Guard,
    EntryKey,
    type Event,
    type Use,
    Outcomes,
    CatchAt,
    FinalizeAt,
    Finish,
    Path,
    SiteCheck,
    AlwaysCheck,
    TestOnly,
    type Arrival,
    type Departure,
} from "../control/events.js";
import type { Selection } from "../publication/select.js";
import type { Written } from "../publication/written.js";
import type { Requirements } from "./carry.js";
import { Built, FromCaller, FromTerm, Unreachable, type Supplier } from "./answers.js";
import { type Fact, Site, Call, Copy, Choice, HeadSite, FieldSite, Parameter, Shape, type NeedId } from "./need.js";
import type { Uses } from "./uses.js";

export function endBinding(work: End): BindingRef | null {
    if (is<EndValue>(work)) {
        const root = work.value.root;
        return is<BindingRef>(root) ? root : null;
    }
    if (is<EndRange>(work)) {
        return work.source;
    }
    return is<EndOffer>(work) ? work.value : work.binding;
}

export class Gap implements ImplicitlyCopyable {
    readonly application: BodyId;
    readonly site: Site;
    readonly property: uint32;
    constructor(application: BodyId, site: Site, property: uint32) {
        this.application = application;
        this.site = site;
        this.property = property;
    }
}

// Read the sealed tables through the source coordinates. Reusing the closed
// rows keeps a second copy of the control-flow graph out of every application.
function supported(requirements: Requirements, supplier: Supplier): boolean {
    if (is<FromCaller>(supplier)) {
        const row = requirements.at(supplier.requirement);
        return is<Parameter>(row.answer) || !is<Parameter>(requirements.answer(row.need));
    }
    if (is<FromTerm>(supplier)) {
        return true;
    }
    if (is<Unreachable>(supplier)) {
        return requirements.exclusion(supplier);
    }
    if (!is<Built>(supplier)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(supplier.parts); i += 1) {
        if (!supported(requirements, rowAt(supplier.parts, i))) {
            return false;
        }
    }
    return true;
}

function supplied(requirements: Requirements, body: BodyId, need: NeedId, site: Site): boolean {
    const values = requirements.supply(body, need, site);
    const direct = requirements.direct(need);
    const extra = is<Parameter>(requirements.answer(need));
    const fact: borrow<Fact> = requirements.need(need).fact;
    if (direct === null) {
        if (is<Call>(fact)) {
            if (extra) {
                return false;
            }
        } else if ((!is<Shape>(fact) || extra) && rowCount(values) !== 1) {
            return false;
        }
    } else if (extra && !is<Parameter>(requirements.at(direct).answer)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(values); i += 1) {
        if (!supported(requirements, rowAt(values, i))) {
            return false;
        }
    }
    return true;
}

function sameTarget(requirements: Requirements, left: Target, right: Target): boolean {
    const groups = requirements.groups();
    if (is<Id<InstanceKey>>(left)) {
        if (!is<Id<InstanceKey>>(right)) {
            return false;
        }
        const a = groups.body(left);
        const b = groups.body(right);
        return is<Id<InstanceKey>>(a) && is<Id<InstanceKey>>(b) && a.same(b);
    }
    if (is<Id<ExternalKey>>(left)) {
        return is<Id<ExternalKey>>(right) && (groups.external(left) ?? left).same(groups.external(right) ?? right);
    }
    if (is<Id<ClosureKey>>(left)) {
        if (!is<Id<ClosureKey>>(right)) {
            return false;
        }
        const a = groups.body(left);
        const b = groups.body(right);
        return is<Id<ClosureKey>>(a) && is<Id<ClosureKey>>(b) && a.same(b);
    }
    if (is<DispatchSlot>(left)) {
        return is<DispatchSlot>(right) && left.position === right.position;
    }
    if (is<Callable>(left)) {
        return is<Callable>(right) && left.exclusive === right.exclusive;
    }
    if (is<Declared>(left)) {
        return is<Declared>(right);
    }
    return is<MachineTarget>(right) && left.type.same(right.type);
}

function events(body: SelectedBody, node: Occurrence): borrow<List<Event>, body> {
    if (is<ExpressionRef>(node)) {
        return body.expression(node).events;
    }
    return body.statement(node).events;
}

function reaches(written: Written, application: BodyId, a: StatementRef, b: StatementRef): boolean {
    const local = written.here(application, a);
    return is<StatementRef>(local) && local.position === b.position;
}

function arrives(written: Written, application: BodyId, a: Arrival, b: Arrival): boolean {
    if (is<CatchAt>(a)) {
        return is<CatchAt>(b) && reaches(written, application, a.handler, b.handler);
    }
    if (is<FinalizeAt>(a)) {
        return is<FinalizeAt>(b) && reaches(written, application, a.body, b.body);
    }
    if (is<Finish>(a)) {
        return is<Finish>(b);
    }
    if (!is<Point>(b)) {
        return false;
    }
    const node = written.here(application, a.node);
    const target = b.node;
    if (is<ExpressionRef>(node)) {
        return is<ExpressionRef>(target) && target.position === node.position;
    }
    return is<StatementRef>(node) && is<StatementRef>(target) && target.position === node.position;
}

function continues(written: Written, application: BodyId, a: Departure, b: Departure): boolean {
    if (
        !a.pending.mode.same(b.pending.mode) ||
        !arrives(written, application, a.arrival, b.arrival) ||
        rowCount(a.continuation) !== rowCount(b.continuation)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.continuation); i += 1) {
        if (!arrives(written, application, rowAt(a.continuation, i), rowAt(b.continuation, i))) {
            return false;
        }
    }
    return true;
}

function cases(event: Event): uint32 {
    const outcomes: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    return is<Outcomes>(outcomes) ? 1 : rowCount(outcomes);
}

// The unprojected entries belong to a particular signal of a particular
// source event. A structurally identical tail at another return cannot cover it.
class Routes {
    readonly joined: borrow<SelectedBody, joined>;
    readonly actual: borrow<SelectedBody, actual>;
    readonly written: borrow<Written, requirements>;
    readonly uses: borrow<Uses, requirements>;
    readonly open: borrow<Cleanup, joined>;
    readonly closed: borrow<Cleanup, actual>;
    readonly application: BodyId;
    readonly path: uint32;
    constructor(requirements: Requirements, joined: SelectedBody, actual: SelectedBody, member: TemplateTypes) {
        this.joined = joined;
        this.actual = actual;
        this.written = requirements.declared().written;
        this.uses = requirements.events();
        this.open = joined.plan();
        this.closed = actual.plan();
        this.application = actual.id;
        this.path = member.path;
    }

    point(a: Point, b: Point): boolean {
        const local = this.uses.event(this.application, new Site(this.path, a));
        return local !== null && samePoint(local, b);
    }

    scope(a: ScopeRef | null, b: ScopeRef | null): boolean {
        if (a === null || b === null) {
            return a === null && b === null;
        }
        const left = rowAt(this.open.regions, a.position);
        const right = rowAt(this.closed.regions, b.position);
        if (left === null || right === null) {
            return false;
        }
        const x = left.enter;
        const y = right.enter;
        return x === null ? y === null : y !== null && this.point(x, y);
    }

    guard(a: Guard, b: Guard): boolean {
        if (!this.scope(a.scope, b.scope)) {
            return false;
        }
        const left = rowAt(this.open.regions, a.scope.position);
        const right = rowAt(this.closed.regions, b.scope.position);
        if (left === null || right === null) {
            return false;
        }
        // Flags are numbered for the whole body. Match the flag in the
        // corresponding lexical scope, independently of earlier scopes.
        for (let i: uint32 = 0; i < rowCount(left.initial) && i < rowCount(right.initial); i += 1) {
            const x = rowAt(left.initial, i);
            const y = rowAt(right.initial, i);
            if (x.guard.position === a.position) {
                return y.guard.position === b.position && x.value === y.value;
            }
        }
        return false;
    }

    entry(first: EntryKey | null, second: EntryKey, following: EntryKey | null): boolean {
        let suffix = following;
        let a: EntryKey | Arrive | null = first;
        let b: EntryKey | Arrive = second;
        while (is<EntryKey>(b)) {
            const right = rowAt(this.closed.entries, b.position);
            b = right.success;
            const start = right.start;
            if (!is<StepRef>(start)) {
                continue;
            }
            const plan = rowAt(this.closed.generals, start.plan.position);
            const member = memberSteps(plan);
            if (tail(member, start) === 0) {
                continue;
            }
            let found = false;
            while (is<EntryKey>(a) || suffix !== null) {
                if (!is<EntryKey>(a)) {
                    a = suffix;
                    suffix = null;
                }
                if (!is<EntryKey>(a)) {
                    break;
                }
                const left = rowAt(this.open.entries, a.position);
                a = left.success;
                const source = left.start;
                if (!is<StepRef>(source) || !this.scope(left.scope, right.scope)) {
                    continue;
                }
                // A failed displaced end can enter an install-only prefix,
                // then return to the same scope to release a different owner.
                const candidate = rowAt(this.open.generals, source.plan.position);
                if (tail(memberSteps(candidate), source) === 0) {
                    continue;
                }
                if (!region(this, source, start, member)) {
                    return false;
                }
                found = true;
                break;
            }
            if (!found) {
                return false;
            }
        }
        return true;
    }

    signal(signal: Signal, before: Outcomes, after: Outcomes): boolean {
        const b = signal.outcome(after);
        if (!is<Path>(b)) {
            return true;
        }
        const a = signal.outcome(before);
        if (is<Path>(a) && signal.bit === signalCompleted.bit) {
            const arrival = a.transfer.arrival;
            if (is<Point>(arrival) && is<ExpressionRef>(arrival.node)) {
                const expression = this.joined.expression(arrival.node);
                const start: borrow<PublishedExpression> = expression.kind;
                if (is<Start<Use>>(start) && start.background && samePoint(start.task.handoff, arrival)) {
                    const site = new Site(this.path, arrival);
                    const answer = this.uses.test(this.application, site);
                    if (answer !== null && !is<IdList<TypeRow>>(answer) && !answer) {
                        return this.ordinary(a.transfer.entry, arrival, b.transfer, start.task.save);
                    }
                }
            }
        }
        return this.entry(is<Path>(a) ? a.transfer.entry : null, b.transfer.entry, null);
    }

    private ends(first: EntryKey, binding: BindingRef): uint32 {
        let count: uint32 = 0;
        let next: EntryKey | Arrive = first;
        while (is<EntryKey>(next)) {
            const entry = rowAt(this.open.entries, next.position);
            next = entry.success;
            const start = entry.start;
            if (!is<StepRef>(start)) {
                continue;
            }
            const plan = rowAt(this.open.generals, start.plan.position);
            const live = reached(plan, start);
            for (let i: uint32 = 0; i < live.count(); i += 1) {
                const step = rowAt(plan.steps, i);
                if (live.at(i) !== 0 && is<Action>(step) && !is<Install>(step.work)) {
                    const owner = endBinding(step.work);
                    if (owner !== null && owner.position === binding.position) {
                        count += 1;
                    }
                }
            }
        }
        return count;
    }

    // The call still runs first. Its ordinary result stays live until the
    // completion of the handoff that specialization forwarded to the call.
    private ordinary(first: EntryKey, point: Point, target: Departure, saved: BindingRef | null): boolean {
        if (saved !== null && this.ends(first, saved) !== 0) {
            return false;
        }
        const steps = events(this.joined, point.node);
        for (let i: uint32 = 0; i < rowCount(steps); i += 1) {
            const step = rowAt(steps, i);
            if (!samePoint(step.point, point)) {
                continue;
            }
            for (let j: uint32 = 0; j < cases(step); j += 1) {
                const path: borrow<Outcome | null> = step.at(j).completed;
                if (
                    is<Path>(path) &&
                    (saved === null || this.ends(path.transfer.entry, saved) <= 1) &&
                    continues(this.written, this.application, path.transfer, target) &&
                    this.entry(first, target.entry, path.transfer.entry)
                ) {
                    return true;
                }
            }
        }
        return false;
    }

    outcome(before: Outcomes, after: Outcomes): boolean {
        const replace = after.replacement;
        return (
            (replace === null || this.entry(before.replacement, replace, null)) &&
            this.signal(signalCompleted, before, after) &&
            this.signal(signalFailed, before, after) &&
            this.signal(signalLeft, before, after) &&
            this.signal(signalYes, before, after) &&
            this.signal(signalNo, before, after) &&
            this.signal(signalClosed, before, after) &&
            this.signal(signalExhausted, before, after)
        );
    }

    difference(before: Event, after: Event): uint32 {
        for (let i: uint32 = 0; i < cases(after); i += 1) {
            const current = after.at(i);
            const failure: borrow<Outcome | null> = current.failed;
            let reason: uint32 = is<Path>(failure) ? 5 : 11;
            for (let j: uint32 = 0; j < cases(before); j += 1) {
                const prior = before.at(j);
                const path: borrow<Outcome | null> = prior.failed;
                if (
                    is<Path>(failure) &&
                    (!is<Path>(path) || !continues(this.written, this.application, path.transfer, failure.transfer))
                ) {
                    continue;
                }
                reason = 11;
                if (this.outcome(prior, current)) {
                    reason = 0;
                    break;
                }
            }
            if (reason !== 0) {
                return reason;
            }
        }
        return 0;
    }
}

function strength(check: SiteCheck): uint32 {
    return is<AlwaysCheck>(check.policy) ? 2 : is<TestOnly>(check.policy) ? 1 : 0;
}

function checks(a: SiteCheck, b: SiteCheck): boolean {
    const open = a.fault;
    const closed = b.fault;
    return (
        strength(a) >= strength(b) &&
        (closed === null || (open !== null && open.label === closed.label && open.text === closed.text))
    );
}

function sameModes(a: Invoke<Use, Invocation>, b: Invoke<Use, Invocation>): boolean {
    const x: borrow<Use | null> = a.receiver;
    const y: borrow<Use | null> = b.receiver;
    if (x === null ? y !== null : y === null || !x.mode.same(y.mode)) {
        return false;
    }
    if (rowCount(a.inputs) !== rowCount(b.inputs)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.inputs); i += 1) {
        if (!rowAt(a.inputs, i).mode.same(rowAt(b.inputs, i).mode)) {
            return false;
        }
    }
    return true;
}

// A clone always reads the same checked operand, including when it is
// implemented by a direct copy and has no callee in the closed body.
function copyInput(
    routes: Routes,
    requirements: Requirements,
    own: DeclarationId,
    site: Site,
    open: Invoke<Use, Invocation>,
    key: InstanceKey,
    input: Use,
): boolean {
    const subject = key.owner;
    if (subject === null || open.callee !== null || open.receiver !== null || rowCount(open.inputs) !== 1) {
        return false;
    }
    const base = routes.written.here(routes.application, rowAt(open.inputs, 0).expression);
    if (base === null || !sameNode(base, input.expression)) {
        return false;
    }
    const keys = requirements.declared().here(own, site);
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        const need = requirements.need(keys.at(i));
        if (is<Copy>(need.fact) && need.fact.explicit && need.subject.same(subject)) {
            return true;
        }
    }
    return false;
}

// The common route and check comparison still applies to a primitive.
function primitiveCall(
    routes: Routes,
    requirements: Requirements,
    own: DeclarationId,
    site: Site,
    open: Invoke<Use, Invocation>,
    closed: PublishedExpression,
): uint32 {
    const target: borrow<Target> = open.target.target;
    if (is<Declared>(target) && is<InstanceKey>(target.key) && target.key.made()) {
        return is<Projection<Use>>(closed) &&
            is<ThroughLoan>(closed.part) &&
            closed.acquire === null &&
            copyInput(routes, requirements, own, site, open, target.key, closed.base)
            ? 0
            : 4;
    }
    if (
        !is<Declared>(target) ||
        !is<RequirementKey>(target.key) ||
        open.callee !== null ||
        open.receiver !== null ||
        rowCount(open.inputs) !== 2 ||
        !(is<Scalar<Use>>(closed)
            ? closed.right !== null
            : is<Interpolate<Use>>(closed) && rowCount(closed.parts) === 2)
    ) {
        return 4;
    }
    const first = routes.written.here(routes.application, rowAt(open.inputs, 0).expression);
    const second = routes.written.here(routes.application, rowAt(open.inputs, 1).expression);
    if (first === null || second === null) {
        return 4;
    }
    if (is<Scalar<Use>>(closed)) {
        const right: borrow<Use | null> = closed.right;
        if (
            right === null ||
            !routes.point(open.invoke, closed.compute) ||
            !sameNode(first, closed.left.expression) ||
            !sameNode(second, right.expression)
        ) {
            return 4;
        }
    } else if (
        !is<Interpolate<Use>>(closed) ||
        !sameNode(first, rowAt(closed.parts, 0).expression) ||
        !sameNode(second, rowAt(closed.parts, 1).expression)
    ) {
        return 4;
    }
    const keys = requirements.declared().here(own, site);
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        const fact: borrow<Fact> = requirements.need(keys.at(i)).fact;
        if (is<Call>(fact) && is<RequirementKey>(fact.open) && fact.open.member.same(target.key.member)) {
            return 0;
        }
    }
    return 4;
}

function invocation(
    routes: Routes,
    requirements: Requirements,
    own: DeclarationId,
    site: Site,
    open: Invoke<Use, Invocation>,
    closed: Invoke<Use, Invocation>,
): uint32 {
    if (!sameModes(open, closed)) {
        return 2;
    }
    const a: borrow<Invocation> = open.target;
    const b: borrow<Invocation> = closed.target;
    if (is<Host>(a.domain) !== is<Host>(b.domain)) {
        return 8;
    }
    if (b.fails && !a.fails) {
        return 5;
    }
    if (b.requiresExecutor && !a.requiresExecutor) {
        return 7;
    }
    if (b.retainsTask && !a.retainsTask) {
        return 3;
    }
    const target: borrow<Target> = a.target;
    if (is<Declared>(target) && is<InstanceKey>(target.key) && target.key.made()) {
        return is<Id<InstanceKey>>(b.target) &&
            closed.callee === null &&
            closed.receiver === null &&
            rowCount(closed.inputs) === 1 &&
            copyInput(routes, requirements, own, site, open, target.key, rowAt(closed.inputs, 0))
            ? 0
            : 4;
    }
    const keys = requirements.declared().here(own, site);
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        if (is<Call>(requirements.need(keys.at(i)).fact)) {
            // The carrier is checked below, at this call's own site.
            return 0;
        }
    }
    return sameTarget(requirements, a.target, b.target) ? 0 : 4;
}

function operation(routes: Routes, requirements: Requirements, own: DeclarationId, node: Occurrence): Gap | null {
    const open: borrow<SelectedBody> = routes.joined;
    const closed: borrow<SelectedBody> = routes.actual;
    const path = routes.path;
    const application = closed.id;
    const steps = events(open, node);
    const uses = requirements.events();
    for (let i: uint32 = 0; i < rowCount(steps); i += 1) {
        const before = rowAt(steps, i);
        const site = new Site(path, before.point);
        const point = uses.event(application, site);
        if (point === null) {
            continue;
        }
        const local = point.node;
        const after = events(closed, local);
        let matched = false;
        for (let j: uint32 = 0; j < rowCount(after); j += 1) {
            const step = rowAt(after, j);
            if (step.point.phase !== point.phase) {
                continue;
            }
            matched = true;
            if (!step.reachable) {
                break;
            }
            if (
                (is<Suspend>(step.phase) && (!before.reachable || !is<Suspend>(before.phase))) ||
                (is<Resume>(step.phase) && (!before.reachable || !is<Resume>(before.phase)))
            ) {
                return new Gap(application, site, 6);
            }
            if (!before.reachable) {
                return new Gap(application, site, 1);
            }
            if (!checks(SiteCheck.fromEvent(before), SiteCheck.fromEvent(step))) {
                return new Gap(application, site, 9);
            }
            const difference = routes.difference(before, step);
            if (difference !== 0) {
                return new Gap(application, site, difference);
            }
            if (is<ExpressionRef>(node) && is<ExpressionRef>(local)) {
                const a: borrow<PublishedExpression> = open.expression(node).kind;
                const b: borrow<PublishedExpression> = closed.expression(local).kind;
                if (is<Invoke<Use, Invocation>>(a) && a.invoke.phase === before.point.phase) {
                    const callDifference = is<Invoke<Use, Invocation>>(b)
                        ? invocation(routes, requirements, own, site, a, b)
                        : primitiveCall(routes, requirements, own, site, a, b);
                    if (callDifference !== 0) {
                        return new Gap(application, site, callDifference);
                    }
                }
            }
            break;
        }
        if (!matched) {
            return new Gap(application, site, 1);
        }
    }
    return null;
}

function correspondingEnd(routes: Routes, a: End, b: End): boolean {
    const left = endBinding(a);
    const right = endBinding(b);
    if (left !== null) {
        const local = routes.written.binding(routes.application, left);
        if (right === null || local === null || local.position !== right.position) {
            return false;
        }
    } else if (right !== null) {
        return false;
    } else if (is<EndValue>(a) && is<EndValue>(b)) {
        const x = a.value.root;
        const y = b.value.root;
        if (is<BindingRef>(x) || is<BindingRef>(y) || !x.same(y)) {
            return false;
        }
    }
    // Ownership has already been paired above. An end can specialize to
    // releasing the same storage without any element or user cleanup.
    if (is<ReleaseStorage>(b)) {
        return is<ReleaseStorage>(a) || (is<EndValue>(a) && rowCount(a.value.path) === 0);
    }
    if (is<EndValue>(a)) {
        return (
            is<EndValue>(b) &&
            (!a.storageOnly || b.storageOnly) &&
            (!b.mayWait || a.mayWait) &&
            components(a.value.path, b.value.path)
        );
    }
    if (is<EndRange>(a)) {
        return is<EndRange>(b) && (!a.storageOnly || b.storageOnly) && routes.point(a.bounds, b.bounds);
    }
    return is<EndOffer>(a) && is<EndOffer>(b);
}

// A zero denotes the continuation outside this plan. All other numbers are
// one more than the step that survives after erasing duties with no work.
function tail(kept: Uint32Vector, next: StepRef | null): uint32 {
    if (next === null) {
        return 0;
    }
    if (next.position >= kept.count()) {
        throw new Error("A cleanup step must follow its successors");
    }
    return kept.at(next.position);
}

function arm(kept: Uint32Vector, yes: StepRef | null, no: StepRef | null, current: uint32): uint32 {
    const a = tail(kept, yes);
    const b = tail(kept, no);
    return a === b ? a : current;
}

function memberSteps(closed: General): Uint32Vector {
    let kept = new Uint32Vector(rowCount(closed.steps));
    for (let i: uint32 = 0; i < rowCount(closed.steps); i += 1) {
        const step = rowAt(closed.steps, i);
        let position = i + 1;
        if (!is<Action>(step)) {
            position = arm(kept, step.yes, step.no, position);
        } else if (is<Install>(step.work)) {
            position = tail(kept, step.success);
        }
        kept.append(position);
    }
    return move(kept);
}

function connection(
    pairs: PairIndex,
    open: Uint32Vector,
    member: Uint32Vector,
    left: StepRef | null,
    right: StepRef | null,
): boolean {
    return pairs.lookup(tail(open, left), tail(member, right)) !== null;
}

function mark(bits: mut<Uint32Vector>, step: StepRef | null): void {
    if (step !== null) {
        bits.replace(step.position, 1);
    }
}

// A general plan holds tails for several exits. Follow failures only from
// the chosen start. A failure may itself enter a shorter tail of this plan.
function reached(plan: General, start: StepRef): Uint32Vector {
    let bits = zeros(start.position + 1);
    mark(bits, start);
    for (let end = start.position + 1; end !== 0; end -= 1) {
        const i = end - 1;
        if (bits.at(i) === 0) {
            continue;
        }
        const row = rowAt(plan.steps, i);
        if (is<Action>(row)) {
            mark(bits, row.success);
        } else {
            mark(bits, row.yes);
            mark(bits, row.no);
            mark(bits, row.join);
        }
    }
    return move(bits);
}

// Two independent entries can share a tail. Preserve all matches until the
// predecessor checks its own edges, without enumerating paths through guards.
function region(routes: Routes, source: StepRef, start: StepRef, member: Uint32Vector): boolean {
    const joined = rowAt(routes.open.generals, source.plan.position);
    const closed = rowAt(routes.closed.generals, start.plan.position);
    const left = reached(joined, source);
    const right = reached(closed, start);
    let open = new Uint32Vector(left.count());
    let pairs = new PairIndex();
    pairs.insert(0, 0, 0);
    for (let j: uint32 = 0; j < left.count(); j += 1) {
        if (left.at(j) === 0) {
            open.append(0);
            continue;
        }
        const before = rowAt(joined.steps, j);
        let retained = j + 1;
        if (is<Action>(before)) {
            if (is<Install>(before.work)) {
                const successor = tail(open, before.success);
                open.append(successor);
                continue;
            }
        } else {
            retained = arm(open, before.yes, before.no, retained);
        }
        let hasWork = false;
        for (let i: uint32 = 0; retained === j + 1 && i < right.count(); i += 1) {
            if (right.at(i) === 0 || member.at(i) !== i + 1) {
                continue;
            }
            const step = rowAt(closed.steps, i);
            if (is<Action>(before)) {
                if (
                    !is<Action>(step) ||
                    is<Install>(before.work) ||
                    is<Install>(step.work) ||
                    !sameSite(before.site, step.site) ||
                    !correspondingEnd(routes, before.work, step.work)
                ) {
                    continue;
                }
                hasWork = true;
                const a: borrow<Departure | null> = before.failure;
                const b: borrow<Departure | null> = step.failure;
                if (
                    (b !== null &&
                        (a === null ||
                            !continues(routes.written, routes.application, a, b) ||
                            !routes.entry(a.entry, b.entry, null))) ||
                    !connection(pairs, open, member, before.success, step.success)
                ) {
                    continue;
                }
            } else if (
                is<Action>(step) ||
                !routes.guard(before.sample, step.sample) ||
                !connection(pairs, open, member, before.yes, step.yes) ||
                !connection(pairs, open, member, before.no, step.no) ||
                !connection(pairs, open, member, before.join, step.join)
            ) {
                continue;
            }
            pairs.insert(j + 1, i + 1, 1);
        }
        if (is<Action>(before) && !hasWork) {
            retained = tail(open, before.success);
        }
        open.append(retained);
    }
    return connection(pairs, open, member, source, start);
}

function needsCovered(
    requirements: Requirements,
    own: DeclarationId,
    path: uint32,
    joined: SelectedBody,
    application: BodyId,
): Gap | null {
    const ids = requirements.declared().of(own);
    for (let i: uint32 = 0; i < ids.count(); i += 1) {
        const id = ids.at(i);
        const need = requirements.need(id);
        for (let j: uint32 = 0; j < rowCount(need.sites); j += 1) {
            const site = rowAt(need.sites, j);
            if (site.path !== path || is<FieldSite>(site.at)) {
                continue;
            }
            if (!supplied(requirements, joined.id, id, site)) {
                return new Gap(application, site, 10);
            }
            if (is<Choice>(need.fact)) {
                requirements.test(application, id, site);
            }
        }
    }
    return null;
}

export function uncovered(
    program: Program,
    selected: Selection,
    requirements: Requirements,
    joined: SelectedBody,
    application: BodyId,
): Gap | null {
    const needs = requirements.declared();
    const list: borrow<BodyList> = selected.facts.bodies;
    const index = is<Id<InstanceKey>>(application) ? list.instance(application) : list.closure(application);
    const first = needs.written.form(application);
    const source: borrow<TemplateTypes | null> = list.written(program, first).body.rows.template;
    const member: borrow<TemplateTypes | null> = list.code(program, index).body.rows.template;
    const root = is<Id<InstanceKey>>(application) ? application : program.closure(application).owner;
    const own = program.rows.sourceOwner(root);
    if (
        own === null ||
        member === null ||
        source === null ||
        source.path !== member.path ||
        joined.owner.serial !== needs.written.body(selected, first).owner.serial
    ) {
        throw new Error("Coverage requires corresponding body paths");
    }
    const path = source.path;
    const closed = selected.body(index, new Host());
    const result = new Site(path, new HeadSite(null, null));
    const a: borrow<Signature> = joined.signature;
    const b: borrow<Signature> = closed.signature;
    if (
        !a.result.mode.same(b.result.mode) ||
        rowCount(a.parameters) !== rowCount(b.parameters) ||
        (a.receiver === null) !== (b.receiver === null)
    ) {
        return new Gap(application, result, 2);
    }
    if (is<Id<InstanceKey>>(application)) {
        const declared = program.types.resultBindingId(program.rows.declaredSignature(own).type);
        const applied = program.instance(application).signature.origins;
        if (
            !a.result.origins.same(declared) ||
            !b.result.origins.same(applied) ||
            (!declared.same(applied) && !program.types.binding(declared).needsProjection())
        ) {
            return new Gap(application, result, 3);
        }
    } else if (!a.result.origins.same(b.result.origins)) {
        return new Gap(application, result, 3);
    }
    if (b.fails && !a.fails) {
        return new Gap(application, result, 5);
    }
    if ((closed.canSuspend && !joined.canSuspend) || (closed.initial !== null && joined.initial === null)) {
        return new Gap(application, result, 6);
    }
    for (let i: uint32 = 0; i < source.bindingCount; i += 1) {
        const ref = new BindingRef(joined.owner, i);
        const local = needs.written.binding(application, ref);
        if (local === null) {
            if (rowCount(member.choices) === 0) {
                return new Gap(application, new Site(path, ref), 1);
            }
            continue;
        }
        const left = joined.binding(ref);
        const right = closed.binding(local);
        if (!left.mode.same(right.mode)) {
            return new Gap(application, new Site(path, ref), 2);
        }
        const node = left.storage.loanNode;
        const loans = requirements.loans();
        if (
            (right.storage.storedLoan &&
                !left.storage.storedLoan &&
                (node === null || loans.lookup(node, 0) === null)) ||
            (right.storage.interfaceLoan &&
                !left.storage.interfaceLoan &&
                (node === null || loans.lookup(node, 1) === null))
        ) {
            return new Gap(application, new Site(path, ref), 3);
        }
    }
    const routes = new Routes(requirements, joined, closed, member);
    for (let i: uint32 = 0; i < source.statementCount; i += 1) {
        const gap = operation(routes, requirements, own, new StatementRef(joined.owner, i));
        if (gap !== null) {
            return gap;
        }
    }
    for (let i: uint32 = 0; i < source.expressions.count(); i += 1) {
        const gap = operation(routes, requirements, own, joined.expressionRef(i));
        if (gap !== null) {
            return gap;
        }
    }
    return needsCovered(requirements, own, path, joined, application);
}
