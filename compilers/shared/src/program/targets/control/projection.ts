import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { SharedField } from "../../../core/bodies/expressions.js";
import { BindingRef, type Enter, Point, type ScopeRef } from "../../../core/bodies/structure.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    sameChanges,
    sameGuard,
    sameInstallation,
    sameSite,
    sameWork,
    Handler,
    PassOn,
    Action,
    Arrive,
    startsHere,
    Cleanup,
    type EntryOrder,
    type End,
    EndOffer,
    EndRange,
    EndSite,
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
import { points } from "./correspondence.js";
import {
    type Arrival,
    type Change,
    type Component,
    Context,
    Departure,
    Deref,
    EntryKey,
    Guard,
    Location,
    Transfer,
    Waiting,
} from "./events.js";
import { commonOrder, sameOrdered, type Order } from "./order.js";

function copies<T extends ImplicitlyCopyable>(rows: List<T>): List<T> {
    let result = createList<T>();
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
            appendRow<Component>(path, new SharedField(item.name, item.type, copies(item.members)));
        } else {
            appendRow<Component>(path, item);
        }
    }
    return new Location(source.root, move(path));
}

function end(work: Work): End {
    if (is<EndValue>(work)) {
        return new EndValue(location(work.value), work.type, work.hook, work.storageOnly, work.mayWait);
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
    return new InstallValue(location(value.destination), value.source, value.at, value.frameOccupancy, value.occupied);
}

class Retention {
    readonly bindings: borrow<Uint32Vector, bindings>;
    readonly through: borrow<Uint32Vector | null, through>;

    constructor(bindings: Uint32Vector, through: Uint32Vector | null) {
        this.bindings = bindings;
        this.through = through;
    }
}

function retained(work: Work, keep: Retention | null): boolean {
    if (keep === null) {
        return true;
    }
    if (is<ReleaseStorage>(work)) {
        return keep.bindings.at(work.binding.position) !== 0;
    }
    if (is<EndValue>(work) && work.storageOnly) {
        const root = work.value.root;
        if (!is<BindingRef>(root)) {
            throw new Error("Physical end has no binding");
        }
        if (keep.bindings.at(root.position) !== 0) {
            return true;
        }
        const through: borrow<Uint32Vector | null> = keep.through;
        if (through !== null && through.at(work.type.position) !== 0) {
            for (let i: uint32 = 0; i < rowCount(work.value.path); i += 1) {
                if (is<Deref>(rowAt(work.value.path, i))) {
                    return true;
                }
            }
        }
        return false;
    }
    return true;
}

// References within one general plan point to earlier rows. Zero means
// completion. Every other answer is one past the original surviving step.
class Suffixes {
    readonly target: Uint32Vector;
    readonly positions: Uint32Vector;
    readonly count: uint32;

    constructor(plan: General, keep: Retention | null) {
        const n = rowCount(plan.steps);
        let target = new Uint32Vector(n);
        let positions = zeros(n);
        let count: uint32 = 0;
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
            }
            target.append(next);
        }
        this.count = count;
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

    samples(input: List<Guard>, changes: List<Change>): List<Guard> {
        let output = createList<Guard>();
        for (let i: uint32 = 0; i < rowCount(input); i += 1) {
            const sample = rowAt(input, i);
            if (this.has(sample)) {
                appendRow(output, sample);
            }
        }
        // Only surviving writes can read an unless guard. Capture it in
        // the same pre-change snapshot as the conditions of this entry.
        for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
            const unless = rowAt(changes, i).unless;
            if (unless === null) {
                continue;
            }
            let seen = false;
            for (let j: uint32 = 0; j < rowCount(output); j += 1) {
                const prior = rowAt(output, j);
                if (prior.scope.position === unless.scope.position && prior.position === unless.position) {
                    seen = true;
                    break;
                }
            }
            if (!seen) {
                appendRow(output, unless);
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
        appendRow(
            waiting,
            new Waiting(item.protect, item.entry, item.pending, arrivals(item.resume), copies(item.closing)),
        );
    }
    return new Context(move(waiting), copies(source.context.closing));
}

function departure(source: Departure): Departure {
    const transfer = new Transfer(source.entry, source.pending, source.arrival);
    return new Departure(transfer, context(source), copies(source.crossed), arrivals(source.continuation));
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
            const join = suffix.redirect(ref, step.join);
            appendRow<Step>(output, new Guarded(step.sample, yes, no, join));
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
                    failure === null ? null : departure(failure),
                ),
            );
        }
    }
    return new General(move(output));
}

// Only an unconditional end of the acquired whole binding protects a region.
function wholeBinding(work: Work): BindingRef | null {
    if (is<ReleaseStorage>(work)) {
        return work.binding;
    }
    if (is<EndValue>(work) && rowCount(work.value.path) === 0) {
        const root = work.value.root;
        if (is<BindingRef>(root)) {
            return root;
        }
    }
    return null;
}

function site(action: Action, guard: Guard | null, acquisitions: List<Enter | Point | null>): EndSite {
    const binding = guard === null ? wholeBinding(action.work) : null;
    return new EndSite(action.site, binding === null ? null : rowAt(acquisitions, binding.position));
}

function ordered(sequence: Order, plan: General, guards: Guards, acquisitions: List<Enter | Point | null>): Ordered {
    let output = createList<OrderedEnd>();
    for (let i: uint32 = 0; i < sequence.ends.count(); i += 1) {
        const action = rowAt(plan.steps, sequence.ends.at(i));
        if (!is<Action>(action)) {
            throw new Error("Expected an end in the proved order");
        }
        const guard = rowAt(sequence.conditions, i);
        const changes = guards.changes(action.before);
        appendRow(
            output,
            new OrderedEnd(
                end(action.work),
                guard,
                move(changes),
                site(action, guard, acquisitions),
                action.failure !== null,
            ),
        );
    }
    return new Ordered(move(output));
}

class Layout {
    readonly suffix: Suffixes;
    sequence: Order | null;
    general: GeneralRef | null;

    constructor(all: Cleanup, ref: GeneralRef, keep: Retention | null, lexical: boolean) {
        const plan = rowAt(all.generals, ref.position);
        const suffix = new Suffixes(plan, keep);
        const sequence = lexical ? commonOrder(all, ref, suffix.target) : null;
        this.suffix = move(suffix);
        this.sequence = move(sequence);
        this.general = null;
    }

    start(original: StepRef): NoWork | OrderedStart | StepRef {
        const step = this.suffix.at(original);
        if (step === 0) {
            return new NoWork();
        }
        const sequence: borrow<Order | null> = this.sequence;
        if (sequence !== null) {
            return new OrderedStart(sequence.starts.at(step - 1) - 1);
        }
        const general = this.general;
        if (general === null) {
            throw new Error("Missing general plan");
        }
        return new StepRef(general, this.suffix.positions.at(step - 1));
    }

    resolve(plan: General, original: StepRef): Departure | null {
        const sequence: borrow<Order | null> = this.sequence;
        if (sequence === null) {
            return null;
        }
        const step = this.suffix.at(original) - 1;
        const failureAt = sequence.failures.at(step);
        if (failureAt === 0) {
            return null;
        }
        const target = sequence.onward.at(step);
        const action = rowAt(plan.steps, failureAt - 1);
        if (!is<Action>(action)) {
            throw new Error("Missing failure on ordered end");
        }
        const failure: borrow<Departure | null> = action.failure;
        if (failure === null) {
            throw new Error("Expected fallible end");
        }
        if (failure.entry.position === target) {
            return departure(failure);
        }
        return afterSuffix(failure, target);
    }
}

function afterSuffix(failure: Departure, target: uint32): Departure {
    const key = new EntryKey(failure.entry.owner, target);
    const transfer = new Transfer(key, failure.pending, failure.arrival);
    let crossed = createList<ScopeRef>();
    for (let i: uint32 = 1; i < rowCount(failure.crossed); i += 1) {
        appendRow(crossed, rowAt(failure.crossed, i));
    }
    return new Departure(transfer, context(failure), move(crossed), arrivals(failure.continuation));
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

function layouts(all: Cleanup, keep: Retention | null): List<Layout> {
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
            const sequence: borrow<Order | null> = layout.sequence;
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

function required(all: Cleanup, plans: List<Layout>, keep: Retention | null): Guards {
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
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(all.entries); i += 1) {
        const entry = rowAt(all.entries, i);
        guards.dependencies(entry.changes);
        const install: borrow<InstallValue | null> = entry.install;
        if (install !== null && is<Guard>(install.occupied)) {
            guards.test(install.occupied, true);
        }
        if (install !== null && is<Guard>(install.frameOccupancy)) {
            guards.test(install.frameOccupancy, true);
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

    constructor(order: Ordered, keep: Retention | null) {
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
                appendRow(
                    ends,
                    new OrderedEnd(
                        end(item.work),
                        item.condition,
                        move(before),
                        new EndSite(item.site, item.activeFrom),
                        item.fails,
                    ),
                );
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
    private readonly acquisitions: borrow<List<Enter | Point | null>, acquisitions>;

    constructor(all: Cleanup, plans: List<Layout>, keep: Retention | null, acquisitions: List<Enter | Point | null>) {
        this.acquisitions = acquisitions;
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
            return new Region(region.scope, region.enter, move(initial), prefix.ordered(region.form, this.guards));
        }
        const id = region.form.position;
        const plan = rowAt(this.plans, id);
        if (plan.suffix.count === 0) {
            if (rowCount(initial) === 0) {
                return null;
            }
            return new Region(region.scope, region.enter, move(initial), new Ordered(createList<OrderedEnd>()));
        }
        const sequence: borrow<Order | null> = plan.sequence;
        if (sequence !== null) {
            const steps = rowAt(this.all.generals, id);
            return new Region(
                region.scope,
                region.enter,
                move(initial),
                ordered(sequence, steps, this.guards, this.acquisitions),
            );
        }
        const general = plan.general;
        if (general === null) {
            throw new Error("Missing projected general reference");
        }
        return new Region(region.scope, region.enter, move(initial), general);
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
            return rowAt(this.plans, id).resolve(rowAt(this.all.generals, id), original);
        }
        const last = prefixFor(this.prefixes, entry.scope).failing;
        if (last === null || last < start.index) {
            return null;
        }
        if (entry.onFailure === null) {
            throw new Error("Missing ordered failure destination");
        }
        return departure(entry.onFailure);
    }

    private retainsGuards(entry: Entry): boolean {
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
    // arrival from an unseen entry. Mark the active path with n+2.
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
                if (startsHere(this.start(entry), entry.install, this.retainsGuards(entry))) {
                    destination = at + 1;
                    break;
                }
                const next = entry.success;
                if (is<Arrive>(next)) {
                    break;
                }
                result.replace(at, n + 2);
                at = next.position;
            }
            if (result.at(at) === n + 2) {
                throw new Error("Cycle of empty cleanup entries");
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

    private resolve(key: EntryKey | Arrive, destinations: Uint32Vector): EntryKey | Arrive {
        if (is<Arrive>(key)) {
            return key;
        }
        const dest = destinations.at(key.position) - 1;
        return dest === rowCount(this.all.entries) ? new Arrive() : rowAt(this.all.entries, dest).key;
    }

    private incoming(entry: Entry, destinations: Uint32Vector): Failure | null {
        const fallback = entry.failure;
        if (fallback === null) {
            return null;
        }
        const dest = this.resolve(entry.key, destinations);
        if (is<Arrive>(dest)) {
            return fallback;
        }
        const target = rowAt(this.all.entries, dest.position);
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
                this.resolve(entry.success, destinations),
                this.incoming(entry, destinations),
            );
            const changes = this.guards.changes(entry.changes);
            const samples = this.guards.samples(entry.sample, changes);
            appendRow(
                entries,
                new Entry(route, move(samples), move(changes), this.failed(entry, start), installation(entry.install)),
            );
        }
        return new Cleanup(this.all.owner, move(entries), move(regions), move(generals));
    }
}

export class CleanupPlan {
    private readonly all: Cleanup;
    private readonly unfiltered: List<Layout>;
    private readonly acquisitions: List<Enter | Point | null>;

    constructor(all: owned<Cleanup>, acquisitions: owned<List<Enter | Point | null>>) {
        this.unfiltered = layouts(all, null);
        this.all = move(all);
        this.acquisitions = move(acquisitions);
    }

    // Include each selected duty before a target filters its native storage.
    endingUses(): List<End> {
        let result = createList<End>();
        for (let i: uint32 = 0; i < rowCount(this.all.regions); i += 1) {
            const region = rowAt(this.all.regions, i);
            if (region === null) {
                continue;
            }
            const form: borrow<Ordered | GeneralRef> = region.form;
            if (is<Ordered>(form)) {
                for (let j: uint32 = 0; j < rowCount(form.ends); j += 1) {
                    appendRow(result, end(rowAt(form.ends, j).work));
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.all.generals); i += 1) {
            const steps: borrow<List<Step>> = rowAt(this.all.generals, i).steps;
            for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
                const step = rowAt(steps, j);
                if (is<Action>(step) && !is<Install>(step.work)) {
                    appendRow(result, end(step.work));
                }
            }
        }
        return move(result);
    }

    equivalent(other: CleanupPlan, order: mut<EntryOrder>): boolean {
        return templateCleanup(this.all, other.all, order);
    }

    project(retained: List<BindingRef>, through: Uint32Vector | null): Cleanup {
        let bindings = zeros(rowCount(this.acquisitions));
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
            const id = rowAt(retained, i);
            if (
                !is<BindingRef>(id) ||
                id.owner.serial !== this.all.owner.serial ||
                id.position >= rowCount(this.acquisitions)
            ) {
                throw new Error("Retained binding outside this body");
            }
            if (bindings.at(id.position) === 0) {
                count += 1;
                bindings.replace(id.position, 1);
            }
        }
        if (count === rowCount(this.acquisitions)) {
            return new Projection(this.all, this.unfiltered, null, this.acquisitions).build();
        }
        const keep = new Retention(bindings, through);
        const plans = layouts(this.all, keep);
        return new Projection(this.all, plans, keep, this.acquisitions).build();
    }
}

function failure(a: Failure | null, b: Failure | null, order: EntryOrder): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    if (is<EnterCleanup>(a)) {
        return is<EnterCleanup>(b) && a.scope.position === b.scope.position && order.same(a.entry, b.entry);
    }
    return (is<PassOn>(a) && is<PassOn>(b)) || (is<Handler>(a) && is<Handler>(b));
}

function failed(a: Departure | null, b: Departure | null, order: EntryOrder): boolean {
    return a === null ? b === null : b !== null && order.sameDeparture(a, b);
}

function nextStep(a: StepRef | null, b: StepRef | null): boolean {
    return a === null ? b === null : b !== null && a.plan.position === b.plan.position && a.position === b.position;
}

function steps(a: Step, b: Step, order: EntryOrder): boolean {
    if (is<Guarded>(a)) {
        return (
            is<Guarded>(b) &&
            sameGuard(a.sample, b.sample) &&
            nextStep(a.yes, b.yes) &&
            nextStep(a.no, b.no) &&
            nextStep(a.join, b.join)
        );
    }
    if (
        !is<Action>(b) ||
        !sameSite(a.site, b.site) ||
        !sameChanges(a.before, b.before) ||
        !nextStep(a.success, b.success) ||
        !failed(a.failure, b.failure, order)
    ) {
        return false;
    }
    const x: borrow<Work> = a.work;
    const y: borrow<Work> = b.work;
    return is<Install>(x) ? is<Install>(y) && order.same(x.entry, y.entry) : sameWork(x, y, true);
}

function initial(a: List<InitialFlag>, b: List<InitialFlag>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        const x = rowAt(a, i);
        const y = rowAt(b, i);
        if (
            !sameGuard(x.guard, y.guard) ||
            x.value !== y.value ||
            x.initialRead !== y.initialRead ||
            x.rewritten !== y.rewritten
        ) {
            return false;
        }
    }
    return true;
}

function entry(a: Entry, b: Entry, order: EntryOrder): boolean {
    const l = a.scope;
    const r = b.scope;
    const left = a.success;
    const right = b.success;
    if (
        !order.same(a.key, b.key) ||
        (l === null ? r !== null : r === null || l.position !== r.position) ||
        (is<Arrive>(left) ? !is<Arrive>(right) : is<Arrive>(right) || !order.same(left, right)) ||
        rowCount(a.sample) !== rowCount(b.sample) ||
        !sameChanges(a.changes, b.changes) ||
        !failed(a.onFailure, b.onFailure, order) ||
        !failure(a.failure, b.failure, order) ||
        !sameInstallation(a.install, b.install, true)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.sample); i += 1) {
        if (!sameGuard(rowAt(a.sample, i), rowAt(b.sample, i))) {
            return false;
        }
    }
    const x = a.start;
    const y = b.start;
    if (is<NoWork>(x)) {
        return is<NoWork>(y);
    }
    if (is<OrderedStart>(x)) {
        return is<OrderedStart>(y) && x.index === y.index;
    }
    return is<StepRef>(y) && nextStep(x, y);
}

function templateCleanup(a: Cleanup, b: Cleanup, order: mut<EntryOrder>): boolean {
    if (
        !order.align(a, b) ||
        rowCount(a.regions) !== rowCount(b.regions) ||
        rowCount(a.generals) !== rowCount(b.generals)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.entries); i += 1) {
        const j = order.right(i);
        if (j !== null && !entry(rowAt(a.entries, i), rowAt(b.entries, j), order)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(a.regions); i += 1) {
        const x = rowAt(a.regions, i);
        const y = rowAt(b.regions, i);
        if (x === null || y === null) {
            if (x !== null || y !== null) {
                return false;
            }
            continue;
        }
        const l: borrow<Ordered | GeneralRef> = x.form;
        const r: borrow<Ordered | GeneralRef> = y.form;
        if (
            x.scope.position !== y.scope.position ||
            !points(x.enter, y.enter) ||
            !initial(x.initial, y.initial) ||
            (is<GeneralRef>(l)
                ? !is<GeneralRef>(r) || l.position !== r.position
                : !is<Ordered>(r) || !sameOrdered(l, r))
        ) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(a.generals); i += 1) {
        const x = rowAt(a.generals, i);
        const y = rowAt(b.generals, i);
        if (rowCount(x.steps) !== rowCount(y.steps)) {
            return false;
        }
        for (let j: uint32 = 0; j < rowCount(x.steps); j += 1) {
            if (!steps(rowAt(x.steps, j), rowAt(y.steps, j), order)) {
                return false;
            }
        }
    }
    return true;
}
