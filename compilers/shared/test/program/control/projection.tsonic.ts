import {
    BindingRef,
    BodyStamp,
    Enter,
    ExpressionRef,
    Point,
    ScopeRef,
    StatementRef,
} from "../../../src/core/bodies/structure.js";
import { is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import { SourceSite } from "../../../src/program/rows/program.js";
import {
    Action,
    Arrive,
    Cleanup,
    EndOffer,
    EnterCleanup,
    Entry,
    EntryRoute,
    General,
    GeneralRef,
    Guarded,
    Handler,
    InitialFlag,
    Install,
    InstallValue,
    NoWork,
    Ordered,
    OrderedEnd,
    OrderedStart,
    PassOn,
    Region,
    ReleaseStorage,
    type Step,
    StepRef,
} from "../../../src/program/targets/control/cleanup.js";
import {
    SiteCheck,
    AlwaysCheck,
    BoundCheck,
    Impossible,
    Path,
    Proven,
    TestOnly,
    type Arrival,
    type Component,
    Location,
    Change,
    Context,
    Departure,
    EntryKey,
    Finish,
    Guard,
    Pending,
    Raise,
    Transfer,
    Waiting,
    Alternatives,
    BreakTo,
    CatchAt,
    Completion,
    ContinueAt,
    Event,
    EventProof,
    EventSite,
    FinalizeAt,
    Outcomes,
    type Reason,
} from "../../../src/program/targets/control/events.js";
import { CleanupPlan } from "../../../src/program/targets/control/projection.js";
import { faultShiftRange, faultZeroDivisor } from "../../../src/types/domains/operators.js";
import { ownedPassing, readPassing } from "../../../src/types/rows/type-rows.js";

function acquisitions(): List<Enter | Point | null> {
    let result = createList<Enter | Point | null>();
    appendRow<Enter | Point | null>(result, null);
    appendRow<Enter | Point | null>(result, null);
    return move(result);
}

function site(i: uint32): SourceSite {
    return new SourceSite("app", "body.ts", i, i + 1);
}

// The lexical exit has an optional physical release and an unconditional
// semantic end. A replacement in the same scope has an independent plan.
function example(branch: boolean, physicalOnly: boolean): CleanupPlan {
    const owner = new BodyStamp(8);
    const scope = new ScopeRef(owner, 0);
    const bit = new Guard(scope, 0);
    const skip = new Guard(scope, 1);
    const plan = new GeneralRef(owner, 0);
    const root = new EntryKey(owner, 0);
    const tail = new EntryKey(owner, 1);
    const local = new EntryKey(owner, 2);
    const replacement = new GeneralRef(owner, 1);
    let steps = createList<Step>();
    const semantic = new EndOffer(new BindingRef(owner, 0));
    const physical = new ReleaseStorage(new BindingRef(owner, 1));
    let next: StepRef | null = null;
    if (!physicalOnly) {
        appendRow<Step>(steps, new Action(semantic, site(1), createList<Change>(), null, null));
        next = new StepRef(plan, 0);
    }
    const at = new StepRef(plan, rowCount(steps));
    let before = createList<Change>();
    appendRow(before, new Change(bit, false, null));
    appendRow<Step>(steps, new Action(physical, site(2), move(before), branch ? null : next, null));
    const start = new StepRef(plan, rowCount(steps));
    appendRow<Step>(steps, new Guarded(bit, at, next, branch ? null : next));
    let store = createList<Step>();
    appendRow<Step>(store, new Action(new Install(local), site(3), createList<Change>(), null, null));
    let plans = createList<General>();
    appendRow(plans, new General(move(steps)));
    appendRow(plans, new General(move(store)));
    let entries = createList<Entry>();
    let sample = createList<Guard>();
    appendRow(sample, bit);
    let changes = createList<Change>();
    appendRow(changes, new Change(bit, false, null));
    const first = new EntryRoute(root, scope, start, tail, new Handler());
    appendRow(entries, new Entry(first, move(sample), move(changes), null, null));
    const last = new EntryRoute(tail, scope, next === null ? new NoWork() : next, new Arrive(), new PassOn());
    let tailChanges = createList<Change>();
    if (physicalOnly) {
        appendRow(tailChanges, new Change(bit, true, skip));
    }
    appendRow(entries, new Entry(last, createList<Guard>(), move(tailChanges), null, null));
    const install = new EntryRoute(local, scope, new StepRef(replacement, 0), new Arrive(), null);
    appendRow(entries, new Entry(install, createList<Guard>(), createList<Change>(), null, null));
    let flags = createList<InitialFlag>();
    appendRow(flags, new InitialFlag(bit, true, false, false));
    if (physicalOnly) {
        appendRow(flags, new InitialFlag(skip, false, true, false));
    }
    let regions = createList<Region | null>();
    appendRow<Region | null>(regions, new Region(scope, null, move(flags), plan));
    return new CleanupPlan(new Cleanup(owner, move(entries), move(regions), move(plans)), acquisitions());
}

export function checked(keep: boolean, branch: boolean, physicalOnly: boolean): boolean {
    const plan = example(branch, physicalOnly);
    let retained = createList<BindingRef>();
    if (keep) {
        const binding = new BindingRef(new BodyStamp(8), 1);
        appendRow(retained, binding);
        appendRow(retained, binding);
    }
    const result = plan.project(retained, null);
    const first = rowAt(result.entries, 0);
    const last = rowAt(result.entries, 1);
    const store = rowAt(result.entries, 2).start;
    if (!is<StepRef>(store) || store.plan.position + 1 !== rowCount(result.generals)) {
        return false;
    }
    const install = rowAt(rowAt(result.generals, store.plan.position).steps, store.position);
    if (!is<Action>(install) || !is<Install>(install.work)) {
        return false;
    }
    const region = rowAt(result.regions, 0);
    if (!keep && physicalOnly) {
        return (
            is<Arrive>(result.first(first.key)) &&
            is<Arrive>(first.success) &&
            region === null &&
            is<Handler>(first.failure) &&
            is<PassOn>(last.failure) &&
            is<NoWork>(first.start) &&
            rowCount(first.changes) === 0 &&
            rowCount(first.sample) === 0
        );
    }
    if (region === null || !is<EnterCleanup>(first.failure) || first.failure.entry.position !== 0) {
        return false;
    }
    if (branch && !physicalOnly) {
        const start = first.start;
        if (!is<GeneralRef>(region.form) || !is<StepRef>(start)) {
            return false;
        }
        const choice = rowAt(rowAt(result.generals, start.plan.position).steps, start.position);
        return is<Guarded>(choice) && choice.join === null;
    }
    if (!is<Ordered>(region.form) || !is<OrderedStart>(first.start) || first.start.index !== 0) {
        return false;
    }
    const count: uint32 = keep && !physicalOnly ? 2 : 1;
    const head = rowAt(region.form.ends, 0);
    if (
        rowCount(region.form.ends) !== count ||
        (head.condition !== null) !== keep ||
        (rowCount(head.before) !== 0) !== keep ||
        is<ReleaseStorage>(head.work) !== keep
    ) {
        return false;
    }
    return physicalOnly ? is<NoWork>(last.start) : is<OrderedStart>(last.start) && last.start.index === count - 1;
}

// Both arms lead to a physical release followed by a local installation.
// Removing the release must redirect the join as well as the two arms.
export function projectedJoin(keep: boolean): boolean {
    const owner = new BodyStamp(8);
    const scope = new ScopeRef(owner, 0);
    const bit = new Guard(scope, 0);
    const key = new EntryKey(owner, 0);
    const plan = new GeneralRef(owner, 0);
    const binding = new BindingRef(owner, 1);
    const shared = new StepRef(plan, 1);
    let steps = createList<Step>();
    appendRow<Step>(steps, new Action(new Install(key), site(1), createList<Change>(), null, null));
    appendRow<Step>(
        steps,
        new Action(new ReleaseStorage(binding), site(2), createList<Change>(), new StepRef(plan, 0), null),
    );
    appendRow<Step>(
        steps,
        new Action(new EndOffer(new BindingRef(owner, 0)), site(3), createList<Change>(), shared, null),
    );
    appendRow<Step>(steps, new Guarded(bit, new StepRef(plan, 2), shared, shared));
    let plans = createList<General>();
    appendRow(plans, new General(move(steps)));
    let sample = createList<Guard>();
    appendRow(sample, bit);
    let entries = createList<Entry>();
    const route = new EntryRoute(key, scope, new StepRef(plan, 3), new Arrive(), null);
    appendRow(entries, new Entry(route, move(sample), createList<Change>(), null, null));
    let flags = createList<InitialFlag>();
    appendRow(flags, new InitialFlag(bit, true, false, false));
    let regions = createList<Region | null>();
    appendRow<Region | null>(regions, new Region(scope, null, move(flags), new Ordered(createList<OrderedEnd>())));
    const source = new CleanupPlan(new Cleanup(owner, move(entries), move(regions), move(plans)), acquisitions());
    let retained = createList<BindingRef>();
    if (keep) {
        appendRow(retained, binding);
    }
    const result = source.project(retained, null);
    const start = rowAt(result.entries, 0).start;
    if (!is<StepRef>(start)) {
        return false;
    }
    const general = rowAt(result.generals, start.plan.position);
    const guard = rowAt(general.steps, start.position);
    if (!is<Guarded>(guard) || guard.join === null || guard.yes === null || guard.no === null) {
        return false;
    }
    const arm = rowAt(general.steps, guard.yes.position);
    const next = rowAt(general.steps, guard.join.position);
    return (
        guard.join.plan.position === start.plan.position &&
        guard.join.position === guard.no.position &&
        is<Action>(arm) &&
        arm.success !== null &&
        arm.success.position === guard.join.position &&
        is<Action>(next) &&
        (keep ? is<ReleaseStorage>(next.work) : is<Install>(next.work))
    );
}

export function noWorkSnapshot(): boolean {
    const plan = example(false, true);
    let retained = createList<BindingRef>();
    appendRow(retained, new BindingRef(new BodyStamp(8), 1));
    const full = plan.project(retained, null);
    const empty = plan.project(createList<BindingRef>(), null);
    const set = rowAt(full.entries, 1);
    const gone = rowAt(empty.entries, 1);
    const region = rowAt(full.regions, 0);
    const target = full.first(set.key);
    return (
        is<EntryKey>(target) &&
        target.position === set.key.position &&
        is<Arrive>(empty.first(gone.key)) &&
        is<NoWork>(set.start) &&
        region !== null &&
        rowCount(region.initial) === 2 &&
        !rowAt(region.initial, 0).initialRead &&
        rowAt(region.initial, 1).initialRead &&
        rowCount(set.changes) === 1 &&
        rowAt(set.changes, 0).guard.position === 0 &&
        rowCount(set.sample) === 1 &&
        rowAt(set.sample, 0).position === 1 &&
        is<EnterCleanup>(set.failure) &&
        set.failure.entry.position === set.key.position &&
        rowCount(gone.sample) === 0 &&
        rowCount(gone.changes) === 0 &&
        is<PassOn>(gone.failure)
    );
}

export function invalid(serial: uint32, index: uint32): uint32 {
    let kept = createList<BindingRef>();
    appendRow(kept, new BindingRef(new BodyStamp(serial), index));
    return rowCount(example(false, false).project(kept, null).entries);
}

function failed(key: EntryKey, inside: boolean): Departure {
    const transfer = new Transfer(key, new Pending(new Raise(), null, ownedPassing), new Finish());
    const context = new Context(createList<Waiting>(), createList<Point>());
    let scopes = createList<ScopeRef>();
    if (inside) {
        appendRow(scopes, new ScopeRef(key.owner, 0));
    }
    return new Departure(transfer, move(context), move(scopes), createList<Arrival>());
}

export function failures(skip: boolean): boolean {
    const owner = new BodyStamp(3);
    const scope = new ScopeRef(owner, 0);
    const plan = new GeneralRef(owner, 0);
    const residual = new EntryKey(owner, 1);
    const exit = new EntryKey(owner, 2);
    const last = new StepRef(plan, 0);
    const first = new StepRef(plan, 1);
    let steps = createList<Step>();
    const b = new EndOffer(new BindingRef(owner, 1));
    const a = new EndOffer(new BindingRef(owner, 0));
    appendRow<Step>(steps, new Action(b, site(2), createList<Change>(), null, failed(exit, false)));
    appendRow<Step>(steps, new Action(a, site(1), createList<Change>(), last, failed(skip ? exit : residual, !skip)));
    let generals = createList<General>();
    appendRow(generals, new General(move(steps)));
    let regions = createList<Region | null>();
    appendRow<Region | null>(regions, new Region(scope, null, createList<InitialFlag>(), plan));
    let entries = createList<Entry>();
    const head = new EntryRoute(new EntryKey(owner, 0), scope, first, new Arrive(), null);
    const tail = new EntryRoute(residual, scope, last, exit, new PassOn());
    const finish = new EntryRoute(exit, null, new NoWork(), new Arrive(), new PassOn());
    appendRow(entries, new Entry(head, createList<Guard>(), createList<Change>(), null, null));
    appendRow(entries, new Entry(tail, createList<Guard>(), createList<Change>(), null, null));
    appendRow(entries, new Entry(finish, createList<Guard>(), createList<Change>(), null, null));
    const bound = new CleanupPlan(new Cleanup(owner, move(entries), move(regions), move(generals)), acquisitions());
    const projected = bound.project(createList<BindingRef>(), null);
    const region = rowAt(projected.regions, 0);
    if (region === null) {
        return false;
    }
    if (skip) {
        return is<GeneralRef>(region.form) && rowCount(projected.generals) === 1;
    }
    const entry = rowAt(projected.entries, 0);
    return (
        is<Ordered>(region.form) &&
        rowCount(region.form.ends) === 2 &&
        rowAt(region.form.ends, 0).fails &&
        rowAt(region.form.ends, 1).fails &&
        entry.onFailure !== null &&
        entry.onFailure.entry.position === 2
    );
}

// Different entry keys, one acquired duty. The failure of either occurrence
// must resume the residual of that exact exit, even in the common order.
export function residuals(otherSite: boolean): boolean {
    const owner = new BodyStamp(17);
    const scope = new ScopeRef(owner, 0);
    const plan = new GeneralRef(owner, 0);
    let steps = createList<Step>();
    let entries = createList<Entry>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const key = new EntryKey(owner, i + 2);
        const at: uint32 = otherSite ? i : 0;
        const value = new EndOffer(new BindingRef(owner, 1));
        appendRow<Step>(steps, new Action(value, site(at), createList<Change>(), null, failed(key, false)));
        const route = new EntryRoute(new EntryKey(owner, i), scope, new StepRef(plan, i), new Arrive(), null);
        appendRow(entries, new Entry(route, createList<Guard>(), createList<Change>(), null, null));
    }
    for (let i: uint32 = 2; i < 4; i += 1) {
        const target = new EntryRoute(new EntryKey(owner, i), null, new NoWork(), new Arrive(), new PassOn());
        appendRow(entries, new Entry(target, createList<Guard>(), createList<Change>(), null, null));
    }
    let regions = createList<Region | null>();
    appendRow<Region | null>(regions, new Region(scope, null, createList<InitialFlag>(), plan));
    let generals = createList<General>();
    appendRow(generals, new General(move(steps)));
    const source = new CleanupPlan(new Cleanup(owner, move(entries), move(regions), move(generals)), acquisitions());
    const projected = source.project(createList<BindingRef>(), null);
    const region = rowAt(projected.regions, 0);
    if (region === null) {
        return false;
    }
    if (otherSite) {
        return is<GeneralRef>(region.form);
    }
    if (!is<Ordered>(region.form) || rowCount(region.form.ends) !== 1) {
        return false;
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const entry = rowAt(projected.entries, i);
        if (
            !is<OrderedStart>(entry.start) ||
            entry.start.index !== 0 ||
            entry.onFailure === null ||
            entry.onFailure.entry.position !== i + 2
        ) {
            return false;
        }
    }
    return true;
}

// The first end succeeds into one copy and fails into another.
// A later failure on either path must have the same disposition.
export function duplicateTail(caught: boolean): boolean {
    const owner = new BodyStamp(13);
    const scope = new ScopeRef(owner, 0);
    const plan = new GeneralRef(owner, 0);
    const exit = new EntryKey(owner, 2);
    const other = new EntryKey(owner, 3);
    const tail = new EntryKey(owner, 1);
    let steps = createList<Step>();
    const last = new EndOffer(new BindingRef(owner, 1));
    appendRow<Step>(steps, new Action(last, site(2), createList<Change>(), null, failed(exit, false)));
    const first = new EndOffer(new BindingRef(owner, 0));
    appendRow<Step>(steps, new Action(first, site(1), createList<Change>(), new StepRef(plan, 0), failed(tail, true)));
    appendRow<Step>(steps, new Action(last, site(2), createList<Change>(), null, failed(other, false)));
    let entries = createList<Entry>();
    const begin = new EntryRoute(new EntryKey(owner, 0), scope, new StepRef(plan, 1), new Arrive(), null);
    const again = new EntryRoute(tail, scope, new StepRef(plan, 2), exit, new PassOn());
    const finish = new EntryRoute(exit, null, new NoWork(), new Arrive(), new PassOn());
    const end = new EntryRoute(other, null, new NoWork(), new Arrive(), caught ? new Handler() : new PassOn());
    appendRow(entries, new Entry(begin, createList<Guard>(), createList<Change>(), null, null));
    appendRow(entries, new Entry(again, createList<Guard>(), createList<Change>(), null, null));
    appendRow(entries, new Entry(finish, createList<Guard>(), createList<Change>(), null, null));
    appendRow(entries, new Entry(end, createList<Guard>(), createList<Change>(), null, null));
    let regions = createList<Region | null>();
    appendRow<Region | null>(regions, new Region(scope, null, createList<InitialFlag>(), plan));
    let generals = createList<General>();
    appendRow(generals, new General(move(steps)));
    const source = new CleanupPlan(new Cleanup(owner, move(entries), move(regions), move(generals)), acquisitions());
    const projected = source.project(createList<BindingRef>(), null);
    const region = rowAt(projected.regions, 0);
    if (region === null) {
        return false;
    }
    if (caught) {
        return is<GeneralRef>(region.form);
    }
    const a = rowAt(projected.entries, 0);
    const b = rowAt(projected.entries, 1);
    return (
        is<Ordered>(region.form) &&
        rowCount(region.form.ends) === 2 &&
        a.onFailure !== null &&
        a.onFailure.entry.position === exit.position &&
        b.onFailure !== null &&
        b.onFailure.entry.position === other.position
    );
}

// Two empty entries precede an install without a step. The source key of
// a failed end remains stable even when the first effective entry changes.
export function chain(serial: uint32, index: uint32, cycle: boolean): boolean {
    const owner = new BodyStamp(8);
    const scope = new ScopeRef(owner, 0);
    const first = new EntryKey(owner, 0);
    const middle = new EntryKey(owner, 1);
    const end = new EntryKey(owner, 2);
    let entries = createList<Entry>();
    const a = new EntryRoute(first, scope, new NoWork(), middle, new PassOn());
    const b = new EntryRoute(middle, scope, new NoWork(), cycle ? first : end, new PassOn());
    const c = new EntryRoute(end, scope, new NoWork(), new Arrive(), null);
    appendRow(entries, new Entry(a, createList<Guard>(), createList<Change>(), null, null));
    appendRow(entries, new Entry(b, createList<Guard>(), createList<Change>(), null, null));
    const at = new Point(new StatementRef(owner, 0), 0);
    const binding = new BindingRef(owner, 0);
    const value = new InstallValue(
        new Location(binding, createList<Component>()),
        new BindingRef(owner, 1),
        at,
        null,
        true,
    );
    appendRow(entries, new Entry(c, createList<Guard>(), createList<Change>(), null, move(value)));
    let regions = createList<Region | null>();
    appendRow<Region | null>(
        regions,
        new Region(scope, at, createList<InitialFlag>(), new Ordered(createList<OrderedEnd>())),
    );
    const plan = new CleanupPlan(
        new Cleanup(owner, move(entries), move(regions), createList<General>()),
        acquisitions(),
    );
    const result = plan.project(createList<BindingRef>(), null);
    const key = result.first(new EntryKey(new BodyStamp(serial), index));
    const start = rowAt(result.entries, 0);
    const next = start.success;
    const failure = start.failure;
    return (
        is<EntryKey>(key) &&
        key.position === 2 &&
        is<EntryKey>(next) &&
        next.position === 2 &&
        is<EnterCleanup>(failure) &&
        failure.entry.position === 2 &&
        rowAt(result.entries, key.position).install !== null
    );
}

function active(variant: uint32): Context {
    const home = new BodyStamp(1);
    const other = new BodyStamp(2);
    const statement = new StatementRef(home, 0);
    const point = new Point(statement, 1);
    const protect = new Point(variant === 1 ? new ExpressionRef(home, 0) : statement, variant === 2 ? 0 : 1);
    const loop = new StatementRef(variant === 3 ? other : home, variant === 4 ? 1 : 0);
    const reason: Reason = variant === 5 ? new ContinueAt(loop) : new BreakTo(loop);
    const input = new BindingRef(variant === 6 ? other : home, 0);
    const pending = new Pending(reason, input, variant === 7 ? readPassing : ownedPassing);
    let resume = createList<Arrival>();
    const catcher = new CatchAt(statement, variant === 8 ? null : input);
    const next = new FinalizeAt(statement, variant === 9 ? 1 : 0);
    appendRow<Arrival>(resume, variant === 10 ? next : catcher);
    appendRow<Arrival>(resume, variant === 10 ? catcher : next);
    let saved = createList<Point>();
    appendRow(saved, new Point(statement, variant === 11 ? 1 : 0));
    let waits = createList<Waiting>();
    appendRow(waits, new Waiting(protect, variant === 14 ? 1 : 0, pending, move(resume), move(saved)));
    if (variant === 12 || variant === 15) {
        appendRow(
            waits,
            new Waiting(point, variant === 15 ? 1 : 0, pending, createList<Arrival>(), createList<Point>()),
        );
    }
    let closing = createList<Point>();
    appendRow(closing, new Point(new StatementRef(variant === 13 ? other : home, 0), 0));
    return new Context(move(waits), move(closing));
}

function answer(variant: uint32): Outcomes {
    const completion = new Completion(null, null, null, false, false);
    const alternatives = new Alternatives(null, null, null, null);
    return new Outcomes(move(completion), move(alternatives), active(variant), null, null);
}

export function selectContext(second: uint32, wanted: uint32, single: boolean, explicit: boolean): uint32 {
    const at = new Point(new StatementRef(new BodyStamp(1), 0), 0);
    const siteOf = new EventSite(at, new Enter(), new EventProof(true, false, false, null), 0);
    let rows = createList<Outcomes>();
    appendRow(rows, answer(0));
    appendRow(rows, answer(second));
    const event = new Event(siteOf, null, single ? answer(0) : move(rows), createList<Location>(), null);
    const index = explicit ? wanted : event.index(active(wanted));
    const selected = event.at(index);
    return explicit ? rowCount(selected.context.waiting) : index;
}

function failureRow(variant: uint32, possible: boolean): Outcomes {
    const key = new EntryKey(new BodyStamp(1), 0);
    const completion = new Completion(
        null,
        possible ? new Path(failed(key, false), site(3)) : new Impossible(),
        null,
        false,
        false,
    );
    return new Outcomes(move(completion), new Alternatives(null, null, null, null), active(variant), null, null);
}

export function siteFailure(single: boolean, first: boolean, second: boolean): boolean {
    const at = new Point(new ExpressionRef(new BodyStamp(1), 0), 0);
    const source = new EventSite(at, new Enter(), new EventProof(true, false, false, null), 0);
    let rows = createList<Outcomes>();
    appendRow(rows, failureRow(0, first));
    appendRow(rows, failureRow(1, second));
    const event = new Event(
        source,
        faultZeroDivisor,
        single ? failureRow(0, first) : move(rows),
        createList<Location>(),
        null,
    );
    const check = SiteCheck.fromEvent(event);
    return (
        check.same(new SiteCheck(null, faultZeroDivisor, first || (!single && second))) &&
        !check.same(new SiteCheck(null, faultShiftRange, check.fails)) &&
        !check.same(new SiteCheck(null, null, check.fails)) &&
        !check.same(new SiteCheck(null, faultZeroDivisor, !check.fails))
    );
}

export function sitePolicy(invalid: boolean): boolean {
    const stamp = new BodyStamp(1);
    const at = new Point(new ExpressionRef(stamp, 0), 0);
    const source = new EventSite(at, new Enter(), new EventProof(true, false, false, null), 0);
    const index = new Location(new BindingRef(stamp, 0), createList<Component>());
    const length = new Location(new BindingRef(stamp, 1), createList<Component>());
    const bound = new BoundCheck(move(index), move(length), false, new Proven());
    const event = new Event(source, move(bound), failureRow(0, false), createList<Location>(), null);
    const empty = new Event(source, null, answer(0), createList<Location>(), null);
    const check = SiteCheck.fromEvent(event);
    const none = SiteCheck.fromEvent(empty);
    const test = new SiteCheck(new TestOnly(), invalid ? faultShiftRange : null, false);
    const always = new SiteCheck(new AlwaysCheck(), null, false);
    return (
        check.same(new SiteCheck(new Proven(), null, false)) &&
        !check.same(none) &&
        !none.same(check) &&
        none.same(new SiteCheck(null, null, false)) &&
        !none.same(new SiteCheck(null, faultShiftRange, false)) &&
        test.same(new SiteCheck(new TestOnly(), null, false)) &&
        always.same(new SiteCheck(new AlwaysCheck(), null, false)) &&
        !test.same(always) &&
        !always.same(test) &&
        !check.same(test) &&
        !check.same(always)
    );
}
