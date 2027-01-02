import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { TemplateTypes } from "../../../core/bodies/body.js";
import type { BodyList } from "../../rows/body-list.js";
import { Id } from "../../../base/identity/id.js";
import { type BodyId, type InstanceKey, type ExternalKey, type ClosureKey } from "../../../core/storage/key.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import { BindingRef, ExpressionRef, StatementRef, type Occurrence, Point } from "../../../core/bodies/structure.js";
import { Call as Invoke } from "../../../core/bodies/expressions.js";
import { MachineTarget } from "../../../core/operations/machine.js";
import { is, move, Error, type ImplicitlyCopyable, type uint32, type borrow } from "../../../platform/core.js";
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
    type Target,
} from "../control/bodies.js";
import {
    Action,
    components,
    sameSite,
    type StepRef,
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
import { Site, Call, Choice, ExitSite, HeadSite, FieldSite, Parameter, type NeedId } from "./need.js";
import type { Needs } from "./sites.js";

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
    if (is<Parameter>(requirements.answer(need))) {
        if (direct === null) {
            if (rowCount(values) === 0) {
                return false;
            }
        } else if (!is<Parameter>(requirements.at(direct).answer)) {
            return false;
        }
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

function coversFailure(written: Written, application: BodyId, open: Event, closed: Event): boolean {
    for (let i: uint32 = 0; i < cases(closed); i += 1) {
        const failure: borrow<Outcome | null> = closed.at(i).failed;
        if (!is<Path>(failure)) {
            continue;
        }
        let found = false;
        for (let j: uint32 = 0; j < cases(open); j += 1) {
            const path: borrow<Outcome | null> = open.at(j).failed;
            if (is<Path>(path) && continues(written, application, path.transfer, failure.transfer)) {
                found = true;
                break;
            }
        }
        if (!found) {
            return false;
        }
    }
    return true;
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

function invocation(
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
    const keys = requirements.declared().here(own, site);
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        if (is<Call>(requirements.need(keys.at(i)).fact)) {
            // The carrier is checked below, at this call's own site.
            return 0;
        }
    }
    return sameTarget(requirements, a.target, b.target) ? 0 : 4;
}

function operation(
    requirements: Requirements,
    own: DeclarationId,
    path: uint32,
    open: SelectedBody,
    closed: SelectedBody,
    node: Occurrence,
): Gap | null {
    const application = closed.id;
    const steps = events(open, node);
    const uses = requirements.events();
    for (let i: uint32 = 0; i < rowCount(steps); i += 1) {
        const before = rowAt(steps, i);
        if (!before.reachable) {
            continue;
        }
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
            if (!checks(SiteCheck.fromEvent(before), SiteCheck.fromEvent(step))) {
                return new Gap(application, site, 9);
            }
            if (!coversFailure(requirements.declared().written, application, before, step)) {
                return new Gap(application, site, 5);
            }
            if (step.resumesWaiting && !before.resumesWaiting) {
                return new Gap(application, site, 6);
            }
            if (is<ExpressionRef>(node) && is<ExpressionRef>(local)) {
                const a: borrow<PublishedExpression> = open.expression(node).kind;
                const b: borrow<PublishedExpression> = closed.expression(local).kind;
                if (is<Invoke<Use, Invocation>>(a) && a.invoke.phase === before.point.phase) {
                    if (!is<Invoke<Use, Invocation>>(b)) {
                        return new Gap(application, site, 4);
                    }
                    const difference = invocation(requirements, own, site, a, b);
                    if (difference !== 0) {
                        return new Gap(application, site, difference);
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

function correspondingEnd(written: Written, application: BodyId, a: End, b: End): boolean {
    const left = endBinding(a);
    const right = endBinding(b);
    if (left !== null) {
        const local = written.binding(application, left);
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
    if (is<EndValue>(a)) {
        return (
            is<EndValue>(b) &&
            a.storageOnly === b.storageOnly &&
            (!b.mayWait || a.mayWait) &&
            components(a.value.path, b.value.path)
        );
    }
    return is<EndRange>(a) ? is<EndRange>(b) : is<EndOffer>(a) ? is<EndOffer>(b) : is<ReleaseStorage>(b);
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

function memberSteps(closed: General, declared: uint32): Uint32Vector {
    let kept = new Uint32Vector(rowCount(closed.steps));
    for (let i: uint32 = 0; i < rowCount(closed.steps); i += 1) {
        const step = rowAt(closed.steps, i);
        let position = i + 1;
        if (!is<Action>(step)) {
            position = arm(kept, step.yes, step.no, position);
        } else if (is<Install>(step.work)) {
            position = tail(kept, step.success);
        } else {
            const place = endBinding(step.work);
            if (place !== null && place.position >= declared) {
                position = tail(kept, step.success);
            }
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

// Two independent entries can share a tail. Preserve all matches until the
// predecessor checks its own edges, without enumerating paths through guards.
function region(
    written: Written,
    application: BodyId,
    joined: General,
    closed: General,
    member: Uint32Vector,
): boolean {
    let open = new Uint32Vector(rowCount(joined.steps));
    let pairs = new PairIndex();
    pairs.insert(0, 0, 0);
    let matched = zeros(member.count());
    for (let j: uint32 = 0; j < rowCount(joined.steps); j += 1) {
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
        for (let i: uint32 = 0; retained === j + 1 && i < member.count(); i += 1) {
            if (member.at(i) !== i + 1) {
                continue;
            }
            const step = rowAt(closed.steps, i);
            if (is<Action>(before)) {
                if (
                    !is<Action>(step) ||
                    is<Install>(before.work) ||
                    is<Install>(step.work) ||
                    !sameSite(before.site, step.site) ||
                    !correspondingEnd(written, application, before.work, step.work)
                ) {
                    continue;
                }
                hasWork = true;
                const a: borrow<Departure | null> = before.failure;
                const b: borrow<Departure | null> = step.failure;
                if (
                    (b !== null && (a === null || !continues(written, application, a, b))) ||
                    !connection(pairs, open, member, before.success, step.success)
                ) {
                    continue;
                }
            } else if (
                is<Action>(step) ||
                !connection(pairs, open, member, before.yes, step.yes) ||
                !connection(pairs, open, member, before.no, step.no) ||
                !connection(pairs, open, member, before.join, step.join)
            ) {
                continue;
            }
            pairs.insert(j + 1, i + 1, 1);
            matched.replace(i, 1);
        }
        if (is<Action>(before) && !hasWork) {
            retained = tail(open, before.success);
        }
        open.append(retained);
    }
    for (let i: uint32 = 0; i < member.count(); i += 1) {
        if (member.at(i) === i + 1 && matched.at(i) === 0) {
            return false;
        }
    }
    return true;
}

function exits(written: Written, path: uint32, joined: SelectedBody, closed: SelectedBody, count: uint32): Gap | null {
    const a = joined.regions();
    const b = closed.regions();
    for (let i: uint32 = 0; i < rowCount(b); i += 1) {
        const member = rowAt(b, i);
        const kept = memberSteps(member, count);
        let matched = false;
        for (let j: uint32 = 0; j < rowCount(a); j += 1) {
            if (region(written, closed.id, rowAt(a, j), member, kept)) {
                matched = true;
                break;
            }
        }
        if (!matched) {
            for (let j: uint32 = 0; j < rowCount(member.steps); j += 1) {
                const row = rowAt(member.steps, j);
                if (is<Action>(row) && !is<Install>(row.work)) {
                    const place = endBinding(row.work);
                    if (place === null || place.position < count) {
                        return new Gap(closed.id, new Site(path, new ExitSite(i, j)), 11);
                    }
                }
            }
        }
    }
    return null;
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
    needs: Needs,
    requirements: Requirements,
    joined: SelectedBody,
    application: BodyId,
): Gap | null {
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
    const result = new Site(path, new HeadSite(null));
    const a: borrow<Signature> = joined.signature;
    const b: borrow<Signature> = closed.signature;
    if (
        !a.result.mode.same(b.result.mode) ||
        rowCount(a.parameters) !== rowCount(b.parameters) ||
        (a.receiver === null) !== (b.receiver === null)
    ) {
        return new Gap(application, result, 2);
    }
    if (!a.result.origins.same(b.result.origins)) {
        return new Gap(application, result, 3);
    }
    if (b.fails && !a.fails) {
        return new Gap(application, result, 5);
    }
    if (closed.canSuspend && !joined.canSuspend) {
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
    for (let i: uint32 = 0; i < source.statementCount; i += 1) {
        const gap = operation(requirements, own, path, joined, closed, new StatementRef(joined.owner, i));
        if (gap !== null) {
            return gap;
        }
    }
    for (let i: uint32 = 0; i < source.expressions.count(); i += 1) {
        const gap = operation(requirements, own, path, joined, closed, joined.expressionRef(i));
        if (gap !== null) {
            return gap;
        }
    }
    const missing = needsCovered(requirements, own, path, joined, application);
    return missing ?? exits(needs.written, path, joined, closed, member.bindingCount);
}
