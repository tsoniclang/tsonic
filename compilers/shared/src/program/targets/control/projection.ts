import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { type Member, SharedField } from "../../../core/bodies/expressions.js";
import { BindingRef, ExpressionRef, Point, type ScopeRef } from "../../../core/bodies/structure.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    Action,
    Arrive,
    Cleanup,
    type End,
    EndOffer,
    EndRange,
    EndValue,
    EnterCleanup,
    Entry,
    EntryRoute,
    type Failure,
    General,
    GeneralRef,
    Guarded,
    type InitialFlag,
    Install,
    InstallValue,
    NoWork,
    Ordered,
    OrderedEnd,
    OrderedStart,
    Region,
    ReleaseStorage,
    type Step,
    StepRef,
    type Work,
} from "./cleanup.js";
import {
    type Arrival,
    CatchAt,
    FinalizeAt,
    Finish,
    Raise,
    type Change,
    type Component,
    Context,
    Departure,
    EntryKey,
    type Guard,
    Location,
    Transfer,
    Waiting,
} from "./events.js";

function members(rows: List<Member>): List<Member> {
    let result = createList<Member>();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        appendRow(result, rowAt(rows, i));
    }
    return move(result);
}

function points(rows: List<Point>): List<Point> {
    let result = createList<Point>();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        appendRow(result, rowAt(rows, i));
    }
    return move(result);
}

function scopesLeft(rows: List<ScopeRef>): List<ScopeRef> {
    let result = createList<ScopeRef>();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        appendRow(result, rowAt(rows, i));
    }
    return move(result);
}

function arrivals(rows: List<Arrival>): List<Arrival> {
    let result = createList<Arrival>();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        appendRow(result, rowAt(rows, i));
    }
    return move(result);
}

function location(source: Location): Location {
    let path = createList<Component>();
    for (let i: uint32 = 0; i < rowCount(source.path); i += 1) {
        const item = rowAt(source.path, i);
        if (is<SharedField>(item)) {
            appendRow<Component>(path, new SharedField(item.name, item.type, members(item.members)));
        } else {
            appendRow<Component>(path, item);
        }
    }
    return new Location(source.root, move(path));
}

function end(work: Work): End {
    if (is<EndValue>(work)) {
        return new EndValue(location(work.value), work.type, work.hook);
    }
    if (is<EndRange>(work)) {
        return work;
    }
    if (is<EndOffer>(work)) {
        return work;
    }
    if (is<ReleaseStorage>(work)) {
        return work;
    }
    throw new Error("An installation cannot be an ordered end");
}

function duty(work: Work): Work {
    if (is<Install>(work)) {
        return work;
    }
    return end(work);
}

function installation(value: InstallValue | null): InstallValue | null {
    if (value === null) {
        return null;
    }
    return new InstallValue(location(value.destination), value.source, value.at);
}

function retained(work: Work, keep: Uint32Vector | null): boolean {
    return keep === null || !is<ReleaseStorage>(work) || keep.at(work.binding.position) !== 0;
}

// References within one general plan point to earlier rows. Zero means
// completion. Every other answer is one past the original surviving step.
class Suffixes {
    private readonly target: Uint32Vector;
    readonly positions: Uint32Vector;
    readonly count: uint32;
    readonly first: uint32;

    constructor(plan: General, keep: Uint32Vector | null) {
        const n = rowCount(plan.steps);
        let target = new Uint32Vector(n);
        let positions = zeros(n);
        let count: uint32 = 0;
        let first: uint32 = 0;
        for (let i: uint32 = 0; i < n; i += 1) {
            const step = rowAt(plan.steps, i);
            let next = i + 1;
            if (is<Guarded>(step)) {
                const yes = step.yes;
                const no = step.no;
                const left: uint32 = yes === null ? 0 : target.at(yes.position);
                const right: uint32 = no === null ? 0 : target.at(no.position);
                if (left === right) {
                    next = left;
                }
            } else if (!retained(step.work, keep)) {
                const success = step.success;
                next = success === null ? 0 : target.at(success.position);
            }
            if (next === i + 1) {
                positions.replace(i, count);
                count += 1;
                first = next;
            }
            target.append(next);
        }
        this.count = count;
        this.first = first;
        this.target = move(target);
        this.positions = move(positions);
    }

    at(ref: StepRef | null): uint32 {
        return ref === null ? 0 : this.target.at(ref.position);
    }

    present(i: uint32): boolean {
        return this.target.at(i) === i + 1;
    }

    redirect(plan: GeneralRef, ref: StepRef | null): StepRef | null {
        const step = this.at(ref);
        return step === 0 ? null : new StepRef(plan, this.positions.at(step - 1));
    }
}

// A surviving test keeps its snapshot and each condition required to
// compute it. Independent flags with no cleanup test keep their writes.
class Guards {
    private keys: PairIndex;
    private used: Uint32Vector;
    private tested: Uint32Vector;
    private links: Graph;

    constructor() {
        this.keys = new PairIndex();
        this.used = new Uint32Vector(0xffff_ffff);
        this.tested = new Uint32Vector(0xffff_ffff);
        this.links = new Graph(0);
    }

    private index(this: mut<Guards>, guard: Guard): uint32 {
        const position = this.keys.count();
        const found = this.keys.insert(guard.scope.position, guard.position, position);
        if (found !== null) {
            return found;
        }
        this.links.addNode();
        this.used.append(0);
        this.tested.append(0);
        return position;
    }

    test(this: mut<Guards>, guard: Guard, active: boolean): void {
        const at = this.index(guard);
        this.tested.replace(at, 1);
        if (active) {
            this.used.replace(at, 1);
        }
    }

    dependencies(this: mut<Guards>, changes: List<Change>): void {
        for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
            const change = rowAt(changes, i);
            const unless = change.unless;
            if (unless !== null) {
                const from = this.index(change.guard);
                const to = this.index(unless);
                this.tested.replace(to, 1);
                this.links.connect(from, to);
            }
        }
    }

    close(this: mut<Guards>): void {
        for (let i: uint32 = 0; i < this.tested.count(); i += 1) {
            if (this.tested.at(i) === 0) {
                this.used.replace(i, 1);
            }
        }
        this.links.spread(this.used);
    }

    has(guard: Guard): boolean {
        const position = this.keys.lookup(guard.scope.position, guard.position);
        return position === null || this.used.at(position) !== 0;
    }

    changes(input: List<Change>): List<Change> {
        let output = createList<Change>();
        for (let i: uint32 = 0; i < rowCount(input); i += 1) {
            const change = rowAt(input, i);
            if (this.has(change.guard)) {
                appendRow(output, change);
            }
        }
        return move(output);
    }

    samples(input: List<Guard>): List<Guard> {
        let output = createList<Guard>();
        for (let i: uint32 = 0; i < rowCount(input); i += 1) {
            const sample = rowAt(input, i);
            if (this.has(sample)) {
                appendRow(output, sample);
            }
        }
        return move(output);
    }

    initial(input: List<InitialFlag>): List<InitialFlag> {
        let output = createList<InitialFlag>();
        for (let i: uint32 = 0; i < rowCount(input); i += 1) {
            const flag = rowAt(input, i);
            if (this.has(flag.guard)) {
                appendRow(output, flag);
            }
        }
        return move(output);
    }
}

function context(source: Departure): Context {
    let waiting = createList<Waiting>();
    for (let i: uint32 = 0; i < rowCount(source.context.waiting); i += 1) {
        const item = rowAt(source.context.waiting, i);
        appendRow(waiting, new Waiting(item.protect, item.pending, arrivals(item.resume), points(item.closing)));
    }
    return new Context(move(waiting), points(source.context.closing));
}

function departure(source: Departure, guards: Guards): Departure {
    const transfer = new Transfer(source.entry, source.pending, source.arrival);
    return new Departure(
        transfer,
        context(source),
        scopesLeft(source.crossed),
        guards.changes(source.changes),
        arrivals(source.continuation),
    );
}

function reduced(plan: General, suffix: Suffixes, ref: GeneralRef, guards: Guards): General {
    let output = createList<Step>();
    for (let i: uint32 = 0; i < rowCount(plan.steps); i += 1) {
        if (!suffix.present(i)) {
            continue;
        }
        const step = rowAt(plan.steps, i);
        if (is<Guarded>(step)) {
            const yes = suffix.redirect(ref, step.yes);
            const no = suffix.redirect(ref, step.no);
            appendRow<Step>(output, new Guarded(step.sample, yes, no));
        } else {
            const failure: borrow<Departure | null> = step.failure;
            const next = suffix.redirect(ref, step.success);
            appendRow<Step>(
                output,
                new Action(
                    duty(step.work),
                    step.site,
                    guards.changes(step.before),
                    next,
                    failure === null ? null : departure(failure, guards),
                ),
            );
        }
    }
    return new General(move(output));
}

// Each enabled end must rejoin the same residual work as its skipped
// branch. A guarded action cannot also be entered without its snapshot.
class Sequence {
    readonly starts: Uint32Vector;
    readonly ends: Uint32Vector;
    readonly conditions: List<Guard | null>;
    readonly failing: uint32 | null;

    constructor(
        starts: owned<Uint32Vector>,
        ends: owned<Uint32Vector>,
        conditions: owned<List<Guard | null>>,
        failing: uint32 | null,
    ) {
        this.starts = move(starts);
        this.ends = move(ends);
        this.conditions = move(conditions);
        this.failing = failing;
    }

    ordered(plan: General, guards: Guards): Ordered {
        let output = createList<OrderedEnd>();
        for (let i: uint32 = 0; i < this.ends.count(); i += 1) {
            const action = rowAt(plan.steps, this.ends.at(i));
            if (!is<Action>(action)) {
                throw new Error("Expected an end in the proved order");
            }
            const changes = guards.changes(action.before);
            appendRow(
                output,
                new OrderedEnd(
                    end(action.work),
                    rowAt(this.conditions, i),
                    move(changes),
                    action.site,
                    action.failure !== null,
                ),
            );
        }
        return new Ordered(move(output));
    }
}

function order(plan: General, suffix: Suffixes): Sequence | null {
    let starts = zeros(rowCount(plan.steps));
    let ends = new Uint32Vector(suffix.count);
    let conditions = createList<Guard | null>();
    let visited: uint32 = 0;
    let cursor = suffix.first;
    let failing: uint32 | null = null;
    while (cursor !== 0) {
        const position = cursor - 1;
        const step = rowAt(plan.steps, position);
        starts.replace(position, ends.count() + 1);
        let condition: Guard | null = null;
        let index = position;
        if (is<Guarded>(step)) {
            const yes = suffix.at(step.yes);
            if (yes === 0) {
                return null;
            }
            index = yes - 1;
            condition = step.sample;
            visited += 1;
        }
        const action = rowAt(plan.steps, index);
        if (!is<Action>(action) || is<Install>(action.work)) {
            return null;
        }
        cursor = suffix.at(action.success);
        if (is<Guarded>(step) && suffix.at(step.no) !== cursor) {
            return null;
        }
        if (action.failure !== null) {
            failing = ends.count();
        }
        ends.append(index);
        appendRow<Guard | null>(conditions, condition);
        visited += 1;
    }
    if (visited !== suffix.count) {
        return null;
    }
    return new Sequence(move(starts), move(ends), move(conditions), failing);
}

function samePoint(left: Point, right: Point): boolean {
    return (
        left.phase === right.phase &&
        (is<ExpressionRef>(left.node)
            ? is<ExpressionRef>(right.node) && left.node.position === right.node.position
            : !is<ExpressionRef>(right.node) && left.node.position === right.node.position)
    );
}

function sameBinding(left: BindingRef | null, right: BindingRef | null): boolean {
    return left === null ? right === null : right !== null && left.position === right.position;
}

function sameArrival(left: Arrival, right: Arrival): boolean {
    if (is<Point>(left)) {
        return is<Point>(right) && samePoint(left, right);
    }
    if (is<CatchAt>(left)) {
        return (
            is<CatchAt>(right) &&
            left.handler.position === right.handler.position &&
            sameBinding(left.error, right.error)
        );
    }
    if (is<FinalizeAt>(left)) {
        return is<FinalizeAt>(right) && left.body.position === right.body.position;
    }
    return is<Finish>(right);
}

// The error may change, but a different waiting context or continuation
// cannot be represented by a single ordered failure destination.
function compatible(left: Departure, right: Departure, skip: uint32): boolean {
    if (
        !is<Raise>(left.pending.reason) ||
        !is<Raise>(right.pending.reason) ||
        !sameBinding(left.pending.payload, right.pending.payload) ||
        !left.pending.mode.same(right.pending.mode) ||
        !sameArrival(left.arrival, right.arrival) ||
        rowCount(left.continuation) !== rowCount(right.continuation) ||
        rowCount(left.crossed) !== rowCount(right.crossed) + skip ||
        rowCount(right.changes) !== 0 ||
        rowCount(left.context.waiting) !== 0 ||
        rowCount(right.context.waiting) !== 0 ||
        rowCount(left.context.closing) !== rowCount(right.context.closing)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left.continuation); i += 1) {
        if (!sameArrival(rowAt(left.continuation, i), rowAt(right.continuation, i))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(right.crossed); i += 1) {
        if (rowAt(left.crossed, i + skip).position !== rowAt(right.crossed, i).position) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(left.context.closing); i += 1) {
        if (!samePoint(rowAt(left.context.closing, i), rowAt(right.context.closing, i))) {
            return false;
        }
    }
    return true;
}

// A failed end may transfer directly out only at the end of the list.
// Otherwise its entry must resume the same suffix without resampling,
// changing any guard or altering the transfer on the way to that suffix.
function onward(all: Cleanup, suffix: Suffixes, plan: GeneralRef, sequence: Sequence): uint32 | null {
    const steps = rowAt(all.generals, plan.position);
    let destination: uint32 | null = null;
    for (let n = sequence.ends.count(); n > 0; n -= 1) {
        const action = rowAt(steps.steps, sequence.ends.at(n - 1));
        if (!is<Action>(action)) {
            throw new Error("Missing ordered action");
        }
        const failure: borrow<Departure | null> = action.failure;
        if (failure === null) {
            continue;
        }
        const next = suffix.at(action.success);
        const last = sequence.failing;
        if (last !== null && last !== n - 1) {
            const final = rowAt(steps.steps, sequence.ends.at(last));
            if (
                !is<Action>(final) ||
                final.failure === null ||
                !compatible(failure, final.failure, suffix.at(final.success) === 0 ? 1 : 0)
            ) {
                return null;
            }
        }
        const target = rowAt(all.entries, failure.entry.position);
        const start = target.start;
        if (next === 0) {
            if (is<StepRef>(start) && start.plan.position === plan.position && suffix.at(start) !== 0) {
                return null;
            }
            destination = failure.entry.position;
            continue;
        }
        if (
            !is<StepRef>(start) ||
            start.plan.position !== plan.position ||
            suffix.at(start) !== next ||
            target.scope === null ||
            rowCount(failure.crossed) === 0 ||
            rowAt(failure.crossed, 0).position !== target.scope.position ||
            rowCount(target.sample) !== 0 ||
            rowCount(target.changes) !== 0 ||
            rowCount(failure.changes) !== 0
        ) {
            return null;
        }
        const after = target.success;
        if (!is<EntryKey>(after) || (destination !== null && destination !== after.position)) {
            return null;
        }
        destination = after.position;
    }
    return destination;
}

class Layout {
    readonly suffix: Suffixes;
    sequence: Sequence | null;
    readonly onward: uint32 | null;
    general: GeneralRef | null;

    constructor(all: Cleanup, ref: GeneralRef, keep: Uint32Vector | null, lexical: boolean) {
        const plan = rowAt(all.generals, ref.position);
        const suffix = new Suffixes(plan, keep);
        let sequence = lexical ? order(plan, suffix) : null;
        let target: uint32 | null = null;
        if (sequence !== null && sequence.failing !== null) {
            target = onward(all, suffix, ref, sequence);
            if (target === null) {
                sequence = null;
            }
        }
        this.onward = target;
        this.suffix = move(suffix);
        this.sequence = move(sequence);
        this.general = null;
    }

    start(original: StepRef): NoWork | OrderedStart | StepRef {
        const step = this.suffix.at(original);
        if (step === 0) {
            return new NoWork();
        }
        const sequence: borrow<Sequence | null> = this.sequence;
        if (sequence !== null) {
            return new OrderedStart(sequence.starts.at(step - 1) - 1);
        }
        const general = this.general;
        if (general === null) {
            throw new Error("Missing general plan");
        }
        return new StepRef(general, this.suffix.positions.at(step - 1));
    }

    resolve(plan: General, start: OrderedStart, guards: Guards): Departure | null {
        const sequence: borrow<Sequence | null> = this.sequence;
        const target = this.onward;
        if (sequence === null || target === null) {
            return null;
        }
        const index = sequence.failing;
        if (index === null || start.index > index) {
            return null;
        }
        const action = rowAt(plan.steps, sequence.ends.at(index));
        if (!is<Action>(action)) {
            throw new Error("Missing failure on ordered end");
        }
        const failure: borrow<Departure | null> = action.failure;
        if (failure === null) {
            throw new Error("Expected fallible end");
        }
        if (failure.entry.position === target) {
            return departure(failure, guards);
        }
        return afterSuffix(failure, target, guards);
    }
}

function afterSuffix(failure: Departure, target: uint32, guards: Guards): Departure {
    const key = new EntryKey(failure.entry.owner, target);
    const transfer = new Transfer(key, failure.pending, failure.arrival);
    let crossed = createList<ScopeRef>();
    for (let i: uint32 = 1; i < rowCount(failure.crossed); i += 1) {
        appendRow(crossed, rowAt(failure.crossed, i));
    }
    return new Departure(
        transfer,
        context(failure),
        move(crossed),
        guards.changes(failure.changes),
        arrivals(failure.continuation),
    );
}

function scopes(all: Cleanup): Uint32Vector {
    let lexical = zeros(rowCount(all.generals));
    for (let i: uint32 = 0; i < rowCount(all.regions); i += 1) {
        const region = rowAt(all.regions, i);
        if (region !== null && is<GeneralRef>(region.form)) {
            lexical.replace(region.form.position, 1);
        }
    }
    return move(lexical);
}

function layouts(all: Cleanup, keep: Uint32Vector | null): List<Layout> {
    const lexical = scopes(all);
    let result = createList<Layout>();
    for (let i: uint32 = 0; i < rowCount(all.generals); i += 1) {
        const ref = new GeneralRef(all.owner, i);
        appendRow(result, new Layout(all, ref, keep, lexical.at(i) !== 0));
    }
    for (let i: uint32 = 0; i < rowCount(all.entries); i += 1) {
        const start = rowAt(all.entries, i).start;
        if (is<StepRef>(start)) {
            let layout = editRow(result, start.plan.position);
            const at = layout.suffix.at(start);
            const sequence: borrow<Sequence | null> = layout.sequence;
            if (at !== 0 && sequence !== null && sequence.starts.at(at - 1) === 0) {
                layout.sequence = null;
            }
        }
    }
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(result); i += 1) {
        let layout = editRow(result, i);
        if (layout.sequence === null && layout.suffix.count !== 0) {
            layout.general = new GeneralRef(all.owner, count);
            count += 1;
        }
    }
    return move(result);
}

function required(all: Cleanup, plans: List<Layout>, keep: Uint32Vector | null): Guards {
    let guards = new Guards();
    for (let i: uint32 = 0; i < rowCount(all.generals); i += 1) {
        const plan = rowAt(all.generals, i);
        const layout = rowAt(plans, i);
        for (let j: uint32 = 0; j < rowCount(plan.steps); j += 1) {
            const step = rowAt(plan.steps, j);
            if (is<Guarded>(step)) {
                guards.test(step.sample, layout.suffix.present(j));
            } else if (layout.suffix.present(j)) {
                guards.dependencies(step.before);
                if (step.failure !== null) {
                    guards.dependencies(step.failure.changes);
                }
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(all.entries); i += 1) {
        const entry = rowAt(all.entries, i);
        guards.dependencies(entry.changes);
        if (entry.onFailure !== null) {
            guards.dependencies(entry.onFailure.changes);
        }
    }
    for (let i: uint32 = 0; i < rowCount(all.regions); i += 1) {
        const region = rowAt(all.regions, i);
        if (region === null || !is<Ordered>(region.form)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.form.ends); j += 1) {
            const item = rowAt(region.form.ends, j);
            const live = retained(item.work, keep);
            const condition = item.condition;
            if (condition !== null) {
                guards.test(condition, live);
            }
            if (live) {
                guards.dependencies(item.before);
            }
        }
    }
    guards.close();
    return move(guards);
}

class Prefix {
    private readonly counts: Uint32Vector;
    readonly count: uint32;
    readonly failing: uint32 | null;

    constructor(order: Ordered, keep: Uint32Vector | null) {
        let counts = new Uint32Vector(rowCount(order.ends));
        let count: uint32 = 0;
        let failing: uint32 | null = null;
        for (let i: uint32 = 0; i < rowCount(order.ends); i += 1) {
            counts.append(count);
            const item = rowAt(order.ends, i);
            if (retained(item.work, keep)) {
                if (item.fails) {
                    failing = count;
                }
                count += 1;
            }
        }
        this.count = count;
        this.failing = failing;
        this.counts = move(counts);
    }

    start(start: OrderedStart): OrderedStart | NoWork {
        const index = this.counts.at(start.index);
        return index === this.count ? new NoWork() : new OrderedStart(index);
    }

    ordered(order: Ordered, guards: Guards): Ordered {
        let ends = createList<OrderedEnd>();
        for (let i: uint32 = 0; i < rowCount(order.ends); i += 1) {
            const next = i + 1 === this.counts.count() ? this.count : this.counts.at(i + 1);
            if (this.counts.at(i) !== next) {
                const item = rowAt(order.ends, i);
                const before = guards.changes(item.before);
                appendRow(ends, new OrderedEnd(end(item.work), item.condition, move(before), item.site, item.fails));
            }
        }
        return new Ordered(move(ends));
    }
}

function prefixFor(prefixes: List<Prefix | null>, scope: ScopeRef | null): borrow<Prefix, prefixes> {
    if (scope === null) {
        throw new Error("Missing scope on ordered suffix");
    }
    const prefix = rowAt(prefixes, scope.position);
    if (prefix === null) {
        throw new Error("Missing ordered region");
    }
    return prefix;
}

class Projection {
    private readonly all: borrow<Cleanup, all>;
    private readonly plans: borrow<List<Layout>, plans>;
    private readonly guards: Guards;
    private readonly prefixes: List<Prefix | null>;

    constructor(all: Cleanup, plans: List<Layout>, keep: Uint32Vector | null) {
        let prefixes = createList<Prefix | null>();
        for (let i: uint32 = 0; i < rowCount(all.regions); i += 1) {
            const region = rowAt(all.regions, i);
            if (region !== null && is<Ordered>(region.form)) {
                appendRow<Prefix | null>(prefixes, new Prefix(region.form, keep));
            } else {
                appendRow<Prefix | null>(prefixes, null);
            }
        }
        this.all = all;
        this.plans = plans;
        this.prefixes = move(prefixes);
        this.guards = required(all, plans, keep);
    }

    private region(region: Region): Region | null {
        const initial = this.guards.initial(region.initial);
        if (is<Ordered>(region.form)) {
            const prefix = prefixFor(this.prefixes, region.scope);
            if (rowCount(initial) === 0 && prefix.count === 0) {
                return null;
            }
            return new Region(region.scope, move(initial), prefix.ordered(region.form, this.guards));
        }
        const id = region.form.position;
        const plan = rowAt(this.plans, id);
        if (plan.suffix.count === 0) {
            if (rowCount(initial) === 0) {
                return null;
            }
            return new Region(region.scope, move(initial), new Ordered(createList<OrderedEnd>()));
        }
        const sequence: borrow<Sequence | null> = plan.sequence;
        if (sequence !== null) {
            const steps = rowAt(this.all.generals, id);
            return new Region(region.scope, move(initial), sequence.ordered(steps, this.guards));
        }
        const general = plan.general;
        if (general === null) {
            throw new Error("Missing projected general reference");
        }
        return new Region(region.scope, move(initial), general);
    }

    private start(entry: Entry): OrderedStart | NoWork | StepRef {
        const at = entry.start;
        if (is<NoWork>(at)) {
            return at;
        }
        if (is<StepRef>(at)) {
            return rowAt(this.plans, at.plan.position).start(at);
        }
        return prefixFor(this.prefixes, entry.scope).start(at);
    }

    private failed(entry: Entry, start: OrderedStart | NoWork | StepRef): Departure | null {
        if (!is<OrderedStart>(start)) {
            return null;
        }
        const original = entry.start;
        if (is<StepRef>(original)) {
            const id = original.plan.position;
            return rowAt(this.plans, id).resolve(rowAt(this.all.generals, id), start, this.guards);
        }
        const last = prefixFor(this.prefixes, entry.scope).failing;
        if (last === null || last < start.index) {
            return null;
        }
        if (entry.onFailure === null) {
            throw new Error("Missing ordered failure destination");
        }
        return departure(entry.onFailure, this.guards);
    }

    private effective(entry: Entry): boolean {
        if (!is<NoWork>(this.start(entry))) {
            return true;
        }
        for (let i: uint32 = 0; i < rowCount(entry.sample); i += 1) {
            if (this.guards.has(rowAt(entry.sample, i))) {
                return true;
            }
        }
        for (let i: uint32 = 0; i < rowCount(entry.changes); i += 1) {
            if (this.guards.has(rowAt(entry.changes, i).guard)) {
                return true;
            }
        }
        return false;
    }

    // Memoize the first effective entry. The marker n+1 distinguishes
    // arrival from an entry that has not been examined.
    private destinations(): Uint32Vector {
        const n = rowCount(this.all.entries);
        let result = zeros(n);
        let pending = new Uint32Vector(n);
        for (let i: uint32 = 0; i < n; i += 1) {
            let at = i;
            let destination: uint32 = n + 1;
            while (result.at(at) === 0) {
                const entry = rowAt(this.all.entries, at);
                pending.append(at);
                if (this.effective(entry)) {
                    destination = at + 1;
                    break;
                }
                const next = entry.success;
                if (is<Arrive>(next)) {
                    break;
                }
                at = next.position;
            }
            if (result.at(at) !== 0) {
                destination = result.at(at);
            }
            while (pending.count() !== 0) {
                result.replace(pending.pop(), destination);
            }
        }
        return move(result);
    }

    private incoming(entry: Entry, destinations: Uint32Vector): Failure | null {
        const fallback = entry.failure;
        if (fallback === null) {
            return null;
        }
        const dest = destinations.at(entry.key.position) - 1;
        if (dest === rowCount(this.all.entries)) {
            return fallback;
        }
        const target = rowAt(this.all.entries, dest);
        const scope = target.scope;
        if (scope === null) {
            throw new Error("Work requires a cleanup scope");
        }
        return new EnterCleanup(scope, target.key);
    }

    build(): Cleanup {
        let generals = createList<General>();
        for (let i: uint32 = 0; i < rowCount(this.plans); i += 1) {
            const plan = rowAt(this.plans, i);
            const ref = plan.general;
            if (ref !== null) {
                appendRow(generals, reduced(rowAt(this.all.generals, i), plan.suffix, ref, this.guards));
            }
        }
        let regions = createList<Region | null>();
        for (let i: uint32 = 0; i < rowCount(this.all.regions); i += 1) {
            const region = rowAt(this.all.regions, i);
            appendRow<Region | null>(regions, region === null ? null : this.region(region));
        }
        const destinations = this.destinations();
        let entries = createList<Entry>();
        for (let i: uint32 = 0; i < rowCount(this.all.entries); i += 1) {
            const entry = rowAt(this.all.entries, i);
            const start = this.start(entry);
            const route = new EntryRoute(
                entry.key,
                entry.scope,
                start,
                entry.success,
                this.incoming(entry, destinations),
            );
            appendRow(
                entries,
                new Entry(
                    route,
                    this.guards.samples(entry.sample),
                    this.guards.changes(entry.changes),
                    this.failed(entry, start),
                    installation(entry.install),
                ),
            );
        }
        return new Cleanup(this.all.owner, move(entries), move(regions), move(generals));
    }
}

export class CleanupPlan {
    private readonly all: Cleanup;
    private readonly unfiltered: List<Layout>;
    private readonly bindingCount: uint32;

    constructor(all: owned<Cleanup>, bindingCount: uint32) {
        this.unfiltered = layouts(all, null);
        this.all = move(all);
        this.bindingCount = bindingCount;
    }

    project(retained: List<BindingRef>): Cleanup {
        let keep = zeros(this.bindingCount);
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
            const id = rowAt(retained, i);
            if (!is<BindingRef>(id) || id.owner.serial !== this.all.owner.serial || id.position >= this.bindingCount) {
                throw new Error("Retained binding outside this body");
            }
            if (keep.at(id.position) === 0) {
                count += 1;
                keep.replace(id.position, 1);
            }
        }
        if (count === this.bindingCount) {
            return new Projection(this.all, this.unfiltered, null).build();
        }
        const plans = layouts(this.all, keep);
        return new Projection(this.all, plans, keep).build();
    }
}
