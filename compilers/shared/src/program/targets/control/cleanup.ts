import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { zeros } from "../../../base/identity/uint32-vector.js";
import { SharedField } from "../../../core/bodies/expressions.js";
import {
    Error,
    is,
    move,
    type borrow,
    type mut,
    type ImplicitlyCopyable,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    BindingRef,
    StatementRef,
    ExpressionRef,
    type BodyStamp,
    type Enter,
    type Point,
    samePoint,
    type ScopeRef,
} from "../../../core/bodies/structure.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import { InstanceKey, type InstanceId, type ExternalId } from "../../../core/storage/key.js";
import { sameTypeId, type TypeId } from "../../../types/rows/type-rows.js";
import type { SourceSite } from "../../rows/program.js";
import {
    ArmPath,
    type Change,
    type Component,
    type Context,
    ContinueHere,
    type Departure,
    Deref,
    EntryKey,
    type Event,
    FieldPath,
    type FrameOccupancy,
    Guard,
    Impossible,
    type Location,
    type Outcome,
    Outcomes,
    Raise,
    SavedIndex,
    sameContinuation,
    sameLocalTransfer,
} from "./events.js";

export class PassOn implements ImplicitlyCopyable {}

export class EnterCleanup implements ImplicitlyCopyable {
    readonly scope: ScopeRef;
    readonly entry: EntryKey;

    constructor(scope: ScopeRef, entry: EntryKey) {
        this.scope = scope;
        this.entry = entry;
    }
}

export class Handler implements ImplicitlyCopyable {}

export type Failure = PassOn | EnterCleanup | Handler;

export class NoWork implements ImplicitlyCopyable {}

export class OrderedStart implements ImplicitlyCopyable {
    readonly index: uint32;

    constructor(index: uint32) {
        this.index = index;
    }
}

export class GeneralRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

export class StepRef implements ImplicitlyCopyable {
    readonly plan: GeneralRef;
    readonly position: uint32;

    constructor(plan: GeneralRef, position: uint32) {
        this.plan = plan;
        this.position = position;
    }
}

export class Arrive implements ImplicitlyCopyable {}

export class EntryRoute implements ImplicitlyCopyable {
    readonly key: EntryKey;
    readonly scope: ScopeRef | null;
    readonly start: NoWork | OrderedStart | StepRef;
    readonly success: EntryKey | Arrive;
    readonly failure: Failure | null;
    constructor(
        key: EntryKey,
        scope: ScopeRef | null,
        start: NoWork | OrderedStart | StepRef,
        success: EntryKey | Arrive,
        failure: Failure | null,
    ) {
        this.key = key;
        this.scope = scope;
        this.start = start;
        this.success = success;
        this.failure = failure;
    }
}

export class Entry {
    readonly key: EntryKey;
    readonly scope: ScopeRef | null;
    readonly sample: List<Guard>;
    readonly changes: List<Change>;
    readonly start: NoWork | OrderedStart | StepRef;
    readonly success: EntryKey | Arrive;
    readonly onFailure: Departure | null;
    readonly failure: Failure | null;
    readonly install: InstallValue | null;

    constructor(
        route: EntryRoute,
        sample: owned<List<Guard>>,
        changes: owned<List<Change>>,
        onFailure: owned<Departure | null>,
        install: owned<InstallValue | null>,
    ) {
        this.key = route.key;
        this.scope = route.scope;
        this.sample = move(sample);
        this.changes = move(changes);
        this.start = route.start;
        this.success = route.success;
        this.onFailure = move(onFailure);
        this.failure = route.failure;
        this.install = move(install);
    }
}

export class Guarded implements ImplicitlyCopyable {
    readonly sample: Guard;
    readonly yes: StepRef | null;
    readonly no: StepRef | null;
    readonly join: StepRef | null;

    constructor(sample: Guard, yes: StepRef | null, no: StepRef | null, join: StepRef | null) {
        this.sample = sample;
        this.yes = yes;
        this.no = no;
        this.join = join;
    }
}

export class EndValue {
    readonly value: Location;
    readonly type: TypeId;
    readonly hook: InstanceId | ExternalId | null;

    readonly storageOnly: boolean;
    readonly mayWait: boolean;

    constructor(
        value: owned<Location>,
        type: TypeId,
        hook: InstanceId | ExternalId | null,
        storageOnly: boolean,
        mayWait: boolean,
    ) {
        this.value = move(value);
        this.type = type;
        this.hook = hook;
        this.storageOnly = storageOnly;
        this.mayWait = mayWait;
    }
}

export class InstallValue {
    readonly destination: Location;
    readonly source: BindingRef | ConstantId | null;
    readonly at: Point;

    readonly occupied: boolean | Guard;
    readonly frameOccupancy: FrameOccupancy | null;

    constructor(
        destination: owned<Location>,
        source: BindingRef | ConstantId | null,
        at: Point,
        frameOccupancy: FrameOccupancy | null,
        occupied: boolean | Guard,
    ) {
        this.destination = move(destination);
        this.source = source;
        this.at = at;
        this.frameOccupancy = frameOccupancy;
        this.occupied = occupied;
    }
}

export class EndRange implements ImplicitlyCopyable {
    readonly source: BindingRef;
    readonly bounds: Point;
    readonly element: TypeId;

    constructor(source: BindingRef, bounds: Point, element: TypeId) {
        this.source = source;
        this.bounds = bounds;
        this.element = element;
    }
}

export class EndOffer implements ImplicitlyCopyable {
    readonly value: BindingRef;

    constructor(value: BindingRef) {
        this.value = value;
    }
}

export class ReleaseStorage implements ImplicitlyCopyable {
    readonly binding: BindingRef;

    constructor(binding: BindingRef) {
        this.binding = binding;
    }
}

export type End = EndValue | EndRange | EndOffer | ReleaseStorage;

export class Install implements ImplicitlyCopyable {
    readonly entry: EntryKey;

    constructor(entry: EntryKey) {
        this.entry = entry;
    }
}

export type Work = End | Install;

export class Action {
    readonly work: Work;
    readonly site: SourceSite;
    readonly before: List<Change>;
    readonly success: StepRef | null;
    readonly failure: Departure | null;

    constructor(
        work: owned<Work>,
        site: SourceSite,
        before: owned<List<Change>>,
        success: StepRef | null,
        failure: owned<Departure | null>,
    ) {
        this.work = move(work);
        this.site = site;
        this.before = move(before);
        this.success = success;
        this.failure = move(failure);
    }
}

export type Step = Guarded | Action;

export class InitialFlag implements ImplicitlyCopyable {
    readonly guard: Guard;
    readonly value: boolean;
    readonly initialRead: boolean;
    readonly rewritten: boolean;

    constructor(guard: Guard, value: boolean, initialRead: boolean, rewritten: boolean) {
        this.guard = guard;
        this.value = value;
        this.initialRead = initialRead;
        this.rewritten = rewritten;
    }
}

export class EndSite implements ImplicitlyCopyable {
    readonly site: SourceSite;
    readonly activeFrom: Enter | Point | null;

    constructor(site: SourceSite, activeFrom: Enter | Point | null) {
        this.site = site;
        this.activeFrom = activeFrom;
    }
}

export class OrderedEnd {
    readonly work: End;
    readonly condition: Guard | null;
    readonly before: List<Change>;
    readonly site: SourceSite;
    readonly activeFrom: Enter | Point | null;
    readonly fails: boolean;

    constructor(
        work: owned<End>,
        condition: Guard | null,
        before: owned<List<Change>>,
        location: EndSite,
        fails: boolean,
    ) {
        this.work = move(work);
        this.condition = condition;
        this.before = move(before);
        this.site = location.site;
        this.activeFrom = location.activeFrom;
        this.fails = fails;
    }
}

export class Ordered {
    readonly ends: List<OrderedEnd>;

    constructor(ends: owned<List<OrderedEnd>>) {
        this.ends = move(ends);
    }
}

export class General {
    readonly steps: List<Step>;

    constructor(steps: owned<List<Step>>) {
        this.steps = move(steps);
    }
}

export class Region {
    readonly scope: ScopeRef;
    readonly enter: Point | null;
    readonly initial: List<InitialFlag>;
    readonly form: Ordered | GeneralRef;

    constructor(
        scope: ScopeRef,
        enter: Point | null,
        initial: owned<List<InitialFlag>>,
        form: owned<Ordered | GeneralRef>,
    ) {
        this.scope = scope;
        this.enter = enter;
        this.initial = move(initial);
        this.form = move(form);
    }
}

export function startsHere(
    start: NoWork | OrderedStart | StepRef,
    install: InstallValue | null,
    guards: boolean,
): boolean {
    return !is<NoWork>(start) || install !== null || guards;
}

export class NativeGroup {
    readonly point: Point;
    readonly representative: uint32;
    readonly indices: List<uint32>;

    constructor(point: Point, representative: uint32, indices: owned<List<uint32>>) {
        this.point = point;
        this.representative = representative;
        this.indices = move(indices);
    }
}

export class Cleanup {
    readonly owner: BodyStamp;
    readonly entries: List<Entry>;
    readonly regions: List<Region | null>;

    readonly generals: List<General>;

    constructor(
        owner: BodyStamp,
        entries: owned<List<Entry>>,
        regions: owned<List<Region | null>>,
        generals: owned<List<General>>,
    ) {
        this.owner = owner;
        this.entries = move(entries);
        this.regions = move(regions);
        this.generals = move(generals);
    }

    first(key: EntryKey): EntryKey | Arrive {
        if (key.owner.serial !== this.owner.serial || key.position >= rowCount(this.entries)) {
            throw new Error("Cleanup entry outside this body");
        }
        const entry = rowAt(this.entries, key.position);
        const guards = rowCount(entry.sample) !== 0 || rowCount(entry.changes) !== 0;
        return startsHere(entry.start, entry.install, guards) ? entry.key : entry.success;
    }

    nativeGroups(event: Event): List<NativeGroup> {
        const node = event.point.node;
        const local = is<StatementRef>(node)
            ? node.owner.serial === this.owner.serial
            : is<ExpressionRef>(node) && node.owner.serial === this.owner.serial;
        if (!local) {
            throw new Error("Event outside this cleanup projection");
        }
        const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
        const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
        let groups = createList<NativeGroup>();
        let assigned = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (assigned.at(i) !== 0) {
                continue;
            }
            let indices = createList<uint32>();
            appendRow(indices, i);
            const first = event.at(i);
            for (let j = i + 1; j < count; j += 1) {
                if (assigned.at(j) === 0 && sameSignals(this, first, event.at(j), event.resumesWaiting)) {
                    assigned.replace(j, 1);
                    appendRow(indices, j);
                }
            }
            appendRow(groups, new NativeGroup(event.point, i, move(indices)));
        }
        return move(groups);
    }
}

// The error may change, but a different waiting context or continuation
// cannot be represented by a single ordered failure destination.
export function compatible(left: Departure, right: Departure, skip: uint32): boolean {
    if (
        !is<Raise>(left.pending.reason) ||
        !is<Raise>(right.pending.reason) ||
        !sameContinuation(left, right) ||
        rowCount(left.crossed) !== rowCount(right.crossed) + skip
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(right.crossed); i += 1) {
        if (rowAt(left.crossed, i + skip).position !== rowAt(right.crossed, i).position) {
            return false;
        }
    }
    return true;
}

export function sameGuard(a: Guard | null, b: Guard | null): boolean {
    return a === null ? b === null : b !== null && a.scope.position === b.scope.position && a.position === b.position;
}

function sameNumber(a: uint32 | null, b: uint32 | null): boolean {
    return a === null ? b === null : b !== null && a === b;
}

function component(a: Component, b: Component): boolean {
    if (is<FieldPath>(a)) {
        return is<FieldPath>(b) && a.type.same(b.type) && a.index === b.index;
    }
    if (is<ArmPath>(a)) {
        return is<ArmPath>(b) && a.type.same(b.type);
    }
    if (is<Deref>(a)) {
        return is<Deref>(b) && a.type.same(b.type);
    }
    if (is<SavedIndex>(a)) {
        if (!is<SavedIndex>(b) || !a.type.same(b.type) || !sameNumber(a.bound, b.bound)) {
            return false;
        }
        const left = a.index;
        const right = b.index;
        if (is<BindingRef>(left)) {
            return is<BindingRef>(right) && left.position === right.position;
        }
        return !is<BindingRef>(right) && left.same(right);
    }
    if (
        !is<SharedField>(b) ||
        !a.type.same(b.type) ||
        a.name !== b.name ||
        rowCount(a.members) !== rowCount(b.members)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.members); i += 1) {
        const left = rowAt(a.members, i);
        const right = rowAt(b.members, i);
        if (!left.type.same(right.type) || !sameNumber(left.field, right.field)) {
            return false;
        }
    }
    return true;
}

function sameLocation(a: Location, b: Location): boolean {
    if (rowCount(a.path) !== rowCount(b.path)) {
        return false;
    }
    const left = a.root;
    const right = b.root;
    if (is<BindingRef>(left)) {
        if (!is<BindingRef>(right) || left.position !== right.position) {
            return false;
        }
    } else if (is<BindingRef>(right) || !left.same(right)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.path); i += 1) {
        if (!component(rowAt(a.path, i), rowAt(b.path, i))) {
            return false;
        }
    }
    return true;
}

function sameWork(a: Work, b: Work): boolean {
    if (is<EndValue>(a)) {
        if (
            !is<EndValue>(b) ||
            a.storageOnly !== b.storageOnly ||
            a.mayWait !== b.mayWait ||
            !a.type.same(b.type) ||
            !sameLocation(a.value, b.value)
        ) {
            return false;
        }
        const left = a.hook;
        const right = b.hook;
        if (left === null || right === null) {
            return left === null && right === null;
        }
        if (is<Id<InstanceKey>>(left)) {
            return is<Id<InstanceKey>>(right) && left.same(right);
        }
        return !is<Id<InstanceKey>>(right) && left.same(right);
    }
    if (is<EndRange>(a)) {
        return (
            is<EndRange>(b) &&
            a.source.position === b.source.position &&
            samePoint(a.bounds, b.bounds) &&
            a.element.same(b.element)
        );
    }
    if (is<EndOffer>(a)) {
        return is<EndOffer>(b) && a.value.position === b.value.position;
    }
    return is<ReleaseStorage>(a) && is<ReleaseStorage>(b) && a.binding.position === b.binding.position;
}

export function sameSite(a: SourceSite, b: SourceSite): boolean {
    return a.instance === b.instance && a.source === b.source && a.start === b.start && a.end === b.end;
}

export function sameEnd(a: Action, b: Action): boolean {
    return (
        sameSite(a.site, b.site) &&
        (a.failure === null) === (b.failure === null) &&
        sameChanges(a.before, b.before) &&
        sameWork(a.work, b.work)
    );
}

function sameChanges(a: List<Change>, b: List<Change>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        const left = rowAt(a, i);
        const right = rowAt(b, i);
        if (
            !sameGuard(left.guard, right.guard) ||
            left.value !== right.value ||
            !sameGuard(left.unless, right.unless)
        ) {
            return false;
        }
    }
    return true;
}

function sameInstallation(a: InstallValue | null, b: InstallValue | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    const left = a.occupied;
    const right = b.occupied;
    if (is<Guard>(left) ? !is<Guard>(right) || !sameGuard(left, right) : is<Guard>(right) || left !== right) {
        return false;
    }
    if (!samePoint(a.at, b.at) || !sameLocation(a.destination, b.destination)) {
        return false;
    }
    const x = a.source;
    const y = b.source;
    if (x === null || y === null) {
        return x === null && y === null;
    }
    if (is<BindingRef>(x)) {
        return is<BindingRef>(y) && x.position === y.position;
    }
    return !is<BindingRef>(y) && x.same(y);
}

function sameScope(a: ScopeRef | null, b: ScopeRef | null): boolean {
    return a === null ? b === null : b !== null && a.position === b.position;
}

function link(pairs: mut<PairIndex>, a: StepRef | null, b: StepRef | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    pairs.insert(a.position, b.position, 1);
    return true;
}

// Before projection, order compares an escaping error exactly. After
// projection a native event can preserve each row's own incoming wait.
class Comparison {
    private readonly all: borrow<Cleanup, all>;
    private readonly left: borrow<Context | null, left>;
    private readonly right: borrow<Context | null, right>;

    constructor(all: Cleanup, left: Context | null, right: Context | null) {
        this.all = all;
        this.left = left;
        this.right = right;
    }

    private next(pairs: mut<PairIndex>, x: EntryKey | Arrive, y: EntryKey | Arrive): boolean {
        if (is<Arrive>(x) || is<Arrive>(y)) {
            return is<Arrive>(x) && is<Arrive>(y);
        }
        if (x.position !== y.position) {
            pairs.insert(x.position, y.position, 1);
        }
        return true;
    }

    private failure(a: Failure | null, b: Failure | null): boolean {
        if (a === null || b === null) {
            return a === null && b === null;
        }
        if (is<EnterCleanup>(a)) {
            return is<EnterCleanup>(b) && sameScope(a.scope, b.scope);
        }
        return is<PassOn>(a) ? is<PassOn>(b) : is<Handler>(b);
    }

    private enter(pairs: mut<PairIndex>, x: EntryKey, y: EntryKey): boolean {
        if (this.left === null) {
            return this.next(pairs, x, y);
        }
        const a = this.all.first(x);
        const b = this.all.first(y);
        return (
            this.failure(rowAt(this.all.entries, x.position).failure, rowAt(this.all.entries, y.position).failure) &&
            this.next(pairs, a, b)
        );
    }

    private transfer(pairs: mut<PairIndex>, x: Departure | null, y: Departure | null): boolean {
        if (x === null || y === null) {
            return x === null && y === null;
        }
        const a: borrow<Context | null> = this.left;
        const b: borrow<Context | null> = this.right;
        if (a !== null && b !== null) {
            if (!sameLocalTransfer(x, y, a, b)) {
                return false;
            }
        } else if (!compatible(x, y, 0)) {
            return false;
        }
        return this.enter(pairs, x.entry, y.entry);
    }

    private action(a: Action, b: Action): boolean {
        const x: borrow<Work> = a.work;
        const y: borrow<Work> = b.work;
        if (!is<Install>(x)) {
            return sameEnd(a, b);
        }
        if (this.left === null || !is<Install>(y) || !sameSite(a.site, b.site) || !sameChanges(a.before, b.before)) {
            return false;
        }
        const first = rowAt(this.all.entries, x.entry.position);
        const second = rowAt(this.all.entries, y.entry.position);
        return first.install !== null && sameInstallation(first.install, second.install);
    }

    // Each pair of plans uses its own step indices. A failed end can
    // return to another entry, so enqueue it in the outer comparison.
    private steps(entries: mut<PairIndex>, a: StepRef, b: StepRef): boolean {
        if (a.plan.position === b.plan.position && a.position === b.position) {
            return true;
        }
        if (this.left === null && a.plan.position !== b.plan.position) {
            return false;
        }
        let pairs = new PairIndex();
        pairs.insert(a.position, b.position, 1);
        const left: borrow<List<Step>> = rowAt(this.all.generals, a.plan.position).steps;
        const right: borrow<List<Step>> = rowAt(this.all.generals, b.plan.position).steps;
        for (let i: uint32 = 0; i < pairs.count(); i += 1) {
            const x = rowAt(left, pairs.leftAt(i));
            const y = rowAt(right, pairs.rightAt(i));
            if (is<Guarded>(x)) {
                if (
                    !is<Guarded>(y) ||
                    !sameGuard(x.sample, y.sample) ||
                    !link(pairs, x.yes, y.yes) ||
                    !link(pairs, x.no, y.no) ||
                    !link(pairs, x.join, y.join)
                ) {
                    return false;
                }
            } else if (
                !is<Action>(y) ||
                !this.action(x, y) ||
                !link(pairs, x.success, y.success) ||
                !this.transfer(entries, x.failure, y.failure)
            ) {
                return false;
            }
        }
        return true;
    }

    private entry(pairs: mut<PairIndex>, a: Entry, b: Entry): boolean {
        if (this.left === null && (a.install !== null || a.onFailure !== null)) {
            return false;
        }
        if (
            !sameInstallation(a.install, b.install) ||
            !this.failure(a.failure, b.failure) ||
            rowCount(a.sample) !== rowCount(b.sample) ||
            !sameChanges(a.changes, b.changes) ||
            !this.transfer(pairs, a.onFailure, b.onFailure) ||
            !this.next(pairs, a.success, b.success)
        ) {
            return false;
        }
        for (let j: uint32 = 0; j < rowCount(a.sample); j += 1) {
            if (!sameGuard(rowAt(a.sample, j), rowAt(b.sample, j))) {
                return false;
            }
        }
        const u = a.start;
        const v = b.start;
        if (is<StepRef>(u)) {
            return is<StepRef>(v) && this.steps(pairs, u, v);
        }
        if (is<OrderedStart>(u)) {
            // A scope identifies its ordered list. An empty crossing
            // carries no such work, even when its source names a scope.
            return is<OrderedStart>(v) && sameScope(a.scope, b.scope) && u.index === v.index;
        }
        return is<NoWork>(v);
    }

    residual(pairs: mut<PairIndex>): boolean {
        for (let i: uint32 = 0; i < pairs.count(); i += 1) {
            const a = rowAt(this.all.entries, pairs.leftAt(i));
            const b = rowAt(this.all.entries, pairs.rightAt(i));
            if (!this.entry(pairs, a, b)) {
                return false;
            }
        }
        return true;
    }

    replacement(pairs: mut<PairIndex>, a: EntryKey | null, b: EntryKey | null): boolean {
        if (a === null || b === null) {
            return a === null && b === null;
        }
        return this.enter(pairs, a, b);
    }

    signal(pairs: mut<PairIndex>, a: Outcome | null, b: Outcome | null, resumes: boolean): boolean {
        if (a === null || b === null) {
            return a === null && b === null;
        }
        if (is<Impossible>(a) || is<Impossible>(b)) {
            return is<Impossible>(a) && is<Impossible>(b);
        }
        if (is<ContinueHere>(a)) {
            return is<ContinueHere>(b) && samePoint(a.next, b.next);
        }
        if (is<ContinueHere>(b)) {
            return false;
        }
        const x = a.fault;
        const y = b.fault;
        if (x === null ? y !== null : y === null || !sameSite(x, y)) {
            return false;
        }
        // Only the terminal pending transfer is implicit. Even an
        // unchanged ResumeWaiting can lead to different remaining ends.
        if (resumes) {
            return this.enter(pairs, a.transfer.entry, b.transfer.entry);
        }
        return this.transfer(pairs, a.transfer, b.transfer);
    }
}

export function sameResidual(all: Cleanup, left: uint32, right: uint32): boolean {
    if (left === right) {
        return true;
    }
    let pairs = new PairIndex();
    pairs.insert(left, right, 1);
    const none: Context | null = null;
    const comparison = new Comparison(all, none, none);
    return comparison.residual(pairs);
}

function sameSignals(all: Cleanup, a: Outcomes, b: Outcomes, resumes: boolean): boolean {
    if (
        a.completesReceiver !== b.completesReceiver ||
        a.conditionalReceiver !== b.conditionalReceiver ||
        !sameTypeId(a.delivered, b.delivered)
    ) {
        return false;
    }
    const compare = new Comparison(all, a.context, b.context);
    let pairs = new PairIndex();
    return (
        compare.replacement(pairs, a.replacement, b.replacement) &&
        compare.signal(pairs, a.completed, b.completed, resumes) &&
        compare.signal(pairs, a.failed, b.failed, false) &&
        compare.signal(pairs, a.left, b.left, false) &&
        compare.signal(pairs, a.yes, b.yes, false) &&
        compare.signal(pairs, a.no, b.no, false) &&
        compare.signal(pairs, a.exhausted, b.exhausted, false) &&
        compare.signal(pairs, a.closed, b.closed, false) &&
        compare.residual(pairs)
    );
}

// Local positions correspond only within a single established template.
export function points(a: Point | null, b: Point | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    const l = a.node;
    const r = b.node;
    if (a.phase !== b.phase) {
        return false;
    }
    return is<ExpressionRef>(l)
        ? is<ExpressionRef>(r) && l.position === r.position
        : !is<ExpressionRef>(r) && l.position === r.position;
}

// Field indices and selectors derive their types from the corresponding root.
export function components(a: List<Component>, b: List<Component>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        const x = rowAt(a, i);
        const y = rowAt(b, i);
        if (is<FieldPath>(x) && is<FieldPath>(y) && x.index === y.index) {
            continue;
        }
        if (is<Deref>(x) && is<Deref>(y)) {
            continue;
        }
        if (is<SavedIndex>(x) && is<SavedIndex>(y)) {
            const l = x.index;
            const r = y.index;
            const u = x.bound;
            const v = y.bound;
            if (
                (u === null ? v === null : v !== null && u === v) &&
                (is<BindingRef>(l) ? is<BindingRef>(r) && l.position === r.position : !is<BindingRef>(r) && l.same(r))
            ) {
                continue;
            }
        }
        return false;
    }
    return true;
}

export function location(a: Location | null, b: Location | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    const l = a.root;
    const r = b.root;
    return (
        (is<BindingRef>(l) ? is<BindingRef>(r) && l.position === r.position : !is<BindingRef>(r) && l.same(r)) &&
        components(a.path, b.path)
    );
}

// Compare the unprojected plan. Installation can be the only work of a
// constructor. A bound failure with no work still has a failure destination.
function failure(a: Failure | null, b: Failure | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    return (is<PassOn>(a) && is<PassOn>(b)) || (is<Handler>(a) && is<Handler>(b));
}

function installation(a: InstallValue | null, b: InstallValue | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    const left = a.occupied;
    const right = b.occupied;
    if (
        is<Guard>(left) ||
        is<Guard>(right) ||
        left !== right ||
        a.frameOccupancy !== null ||
        b.frameOccupancy !== null ||
        !points(a.at, b.at) ||
        !location(a.destination, b.destination)
    ) {
        return false;
    }
    const from = a.source;
    const other = b.source;
    if (from === null || other === null) {
        return from === null && other === null;
    }
    return is<BindingRef>(from)
        ? is<BindingRef>(other) && from.position === other.position
        : !is<BindingRef>(other) && from.same(other);
}

function entry(a: Entry, b: Entry): boolean {
    const l = a.scope;
    const r = b.scope;
    const left = a.success;
    const right = b.success;
    if (
        a.key.position !== b.key.position ||
        (l === null ? r !== null : r === null || l.position !== r.position) ||
        (is<Arrive>(left) ? !is<Arrive>(right) : is<Arrive>(right) || left.position !== right.position) ||
        rowCount(a.sample) !== 0 ||
        rowCount(b.sample) !== 0 ||
        rowCount(a.changes) !== 0 ||
        rowCount(b.changes) !== 0 ||
        a.onFailure !== null ||
        b.onFailure !== null ||
        !failure(a.failure, b.failure) ||
        !installation(a.install, b.install)
    ) {
        return false;
    }
    const x = a.start;
    const y = b.start;
    if (is<NoWork>(x)) {
        return is<NoWork>(y);
    }
    return is<StepRef>(x) && is<StepRef>(y) && x.plan.position === y.plan.position && x.position === y.position;
}

export function simpleCleanup(a: Cleanup, b: Cleanup): boolean {
    if (
        rowCount(a.entries) !== rowCount(b.entries) ||
        rowCount(a.regions) !== rowCount(b.regions) ||
        rowCount(a.generals) !== rowCount(b.generals)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.entries); i += 1) {
        if (!entry(rowAt(a.entries, i), rowAt(b.entries, i))) {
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
            rowCount(x.initial) !== 0 ||
            rowCount(y.initial) !== 0 ||
            !is<GeneralRef>(l) ||
            !is<GeneralRef>(r) ||
            l.position !== r.position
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
            const l = rowAt(x.steps, j);
            const r = rowAt(y.steps, j);
            if (
                !is<Action>(l) ||
                !is<Action>(r) ||
                l.failure !== null ||
                r.failure !== null ||
                l.success !== null ||
                r.success !== null ||
                rowCount(l.before) !== 0 ||
                rowCount(r.before) !== 0 ||
                !sameSite(l.site, r.site)
            ) {
                return false;
            }
            const one: borrow<Work> = l.work;
            const two: borrow<Work> = r.work;
            if (is<ReleaseStorage>(one)) {
                if (!is<ReleaseStorage>(two) || one.binding.position !== two.binding.position) {
                    return false;
                }
            } else if (!is<Install>(one) || !is<Install>(two) || one.entry.position !== two.entry.position) {
                return false;
            }
        }
    }
    return true;
}
