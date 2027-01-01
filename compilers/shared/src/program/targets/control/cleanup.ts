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
    BreakTo,
    CatchAt,
    ContinueAt,
    Finish,
    Normal,
    ReturnResult,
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

function component(a: Component, b: Component, template: boolean): boolean {
    if (is<FieldPath>(a)) {
        return is<FieldPath>(b) && a.index === b.index && (template || a.type.same(b.type));
    }
    if (is<ArmPath>(a)) {
        return (
            is<ArmPath>(b) &&
            (a.type.same(b.type) ||
                (template && a.templateStep !== null && b.templateStep !== null && a.templateStep === b.templateStep))
        );
    }
    if (is<Deref>(a)) {
        return is<Deref>(b) && (template || a.type.same(b.type));
    }
    if (is<SavedIndex>(a)) {
        if (!is<SavedIndex>(b) || (!template && !a.type.same(b.type)) || !sameNumber(a.bound, b.bound)) {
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

function path(a: List<Component>, b: List<Component>, template: boolean): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        if (!component(rowAt(a, i), rowAt(b, i), template)) {
            return false;
        }
    }
    return true;
}

function sameLocation(a: Location, b: Location, template: boolean): boolean {
    const left = a.root;
    const right = b.root;
    if (is<BindingRef>(left)) {
        if (!is<BindingRef>(right) || left.position !== right.position) {
            return false;
        }
    } else if (is<BindingRef>(right) || !left.same(right)) {
        return false;
    }
    return path(a.path, b.path, template);
}

export function sameWork(a: Work, b: Work, template: boolean): boolean {
    if (is<EndValue>(a)) {
        if (
            !is<EndValue>(b) ||
            a.storageOnly !== b.storageOnly ||
            a.mayWait !== b.mayWait ||
            (!template && !a.type.same(b.type)) ||
            !sameLocation(a.value, b.value, template)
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
            (template ? points(a.bounds, b.bounds) : samePoint(a.bounds, b.bounds)) &&
            a.element.same(b.element)
        );
    }
    if (is<EndOffer>(a)) {
        return !template && is<EndOffer>(b) && a.value.position === b.value.position;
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
        sameWork(a.work, b.work, false)
    );
}

export function sameChanges(a: List<Change>, b: List<Change>): boolean {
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

export function sameInstallation(a: InstallValue | null, b: InstallValue | null, template: boolean): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    const left = a.occupied;
    const right = b.occupied;
    if (is<Guard>(left) ? !is<Guard>(right) || !sameGuard(left, right) : is<Guard>(right) || left !== right) {
        return false;
    }
    if (
        (template
            ? a.frameOccupancy !== null || b.frameOccupancy !== null || !points(a.at, b.at)
            : !samePoint(a.at, b.at)) ||
        !sameLocation(a.destination, b.destination, template)
    ) {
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
        return first.install !== null && sameInstallation(first.install, second.install, false);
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
            !sameInstallation(a.install, b.install, false) ||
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

export function binding(a: BindingRef | null, b: BindingRef | null): boolean {
    return a === null ? b === null : b !== null && a.position === b.position;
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
    return path(a, b, true);
}

export function location(a: Location | null, b: Location | null): boolean {
    return a === null ? b === null : b !== null && sameLocation(a, b, true);
}

function propagates(entry: Entry, scope: uint32, last: boolean): boolean {
    const next = entry.success;
    return (
        entry.scope !== null &&
        entry.scope.position === scope &&
        is<NoWork>(entry.start) &&
        is<PassOn>(entry.failure) &&
        rowCount(entry.sample) === 0 &&
        rowCount(entry.changes) === 0 &&
        entry.install === null &&
        entry.onFailure === null &&
        (last ? is<Arrive>(next) : !is<Arrive>(next) && next.position === entry.key.position + 1)
    );
}

export class EntryOrder {
    private scopes: PairIndex;
    private ends: PairIndex;
    private pairs: PairIndex;

    constructor() {
        this.scopes = new PairIndex();
        this.ends = new PairIndex();
        this.pairs = new PairIndex();
    }

    omit(this: mut<EntryOrder>, side: uint32, transfer: Departure): boolean {
        const count = rowCount(transfer.crossed);
        if (
            count === 0 ||
            !is<Raise>(transfer.pending.reason) ||
            transfer.pending.payload === null ||
            !transfer.pending.mode.owned() ||
            !is<Finish>(transfer.arrival) ||
            rowCount(transfer.continuation) !== 0 ||
            rowCount(transfer.context.waiting) !== 0 ||
            rowCount(transfer.context.closing) !== 0
        ) {
            return false;
        }
        const start = transfer.entry.position;
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.scopes.insert(side, start + i, rowAt(transfer.crossed, i).position) !== null) {
                return false;
            }
        }
        this.ends.insert(side, start + count - 1, 1);
        return true;
    }

    right(left: uint32): uint32 | null {
        return this.scopes.count() === 0 ? left : this.pairs.lookup(left, 0);
    }

    same(left: EntryKey, right: EntryKey): boolean {
        const match = this.right(left.position);
        return match !== null && match === right.position;
    }

    propagates(side: uint32, entry: EntryKey): boolean {
        const position = entry.position;
        return (
            this.scopes.lookup(side, position) !== null &&
            (position === 0 ||
                this.scopes.lookup(side, position - 1) === null ||
                this.ends.lookup(side, position - 1) !== null)
        );
    }

    align(this: mut<EntryOrder>, a: Cleanup, b: Cleanup): boolean {
        const left = rowCount(a.entries);
        const right = rowCount(b.entries);
        if (this.scopes.count() === 0) {
            return left === right;
        }
        let i: uint32 = 0;
        let j: uint32 = 0;
        let skipped: uint32 = 0;
        while (i < left || j < right) {
            const x = this.scopes.lookup(0, i);
            const y = this.scopes.lookup(1, j);
            if (x !== null) {
                if (i === left || !propagates(rowAt(a.entries, i), x, this.ends.lookup(0, i) !== null)) {
                    return false;
                }
                i += 1;
                skipped += 1;
            } else if (y !== null) {
                if (j === right || !propagates(rowAt(b.entries, j), y, this.ends.lookup(1, j) !== null)) {
                    return false;
                }
                j += 1;
                skipped += 1;
            } else {
                if (i === left || j === right) {
                    return false;
                }
                this.pairs.insert(i, 0, j);
                i += 1;
                j += 1;
            }
        }
        return skipped === this.scopes.count();
    }

    sameDeparture(x: Departure, y: Departure): boolean {
        if (
            !this.same(x.entry, y.entry) ||
            rowCount(x.crossed) !== rowCount(y.crossed) ||
            rowCount(x.continuation) !== 0 ||
            rowCount(y.continuation) !== 0 ||
            rowCount(x.context.waiting) !== 0 ||
            rowCount(y.context.waiting) !== 0 ||
            rowCount(x.context.closing) !== 0 ||
            rowCount(y.context.closing) !== 0
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(x.crossed); i += 1) {
            if (rowAt(x.crossed, i).position !== rowAt(y.crossed, i).position) {
                return false;
            }
        }
        const u = x.pending.reason;
        const v = y.pending.reason;
        const end = x.arrival;
        const other = y.arrival;
        return (
            ((is<Normal>(u) && is<Normal>(v)) ||
                (is<ReturnResult>(u) && is<ReturnResult>(v)) ||
                (is<Raise>(u) && is<Raise>(v)) ||
                (is<BreakTo>(u) && is<BreakTo>(v) && u.loop.position === v.loop.position) ||
                (is<ContinueAt>(u) && is<ContinueAt>(v) && u.loop.position === v.loop.position)) &&
            binding(x.pending.payload, y.pending.payload) &&
            x.pending.mode.same(y.pending.mode) &&
            ((is<Finish>(end) && is<Finish>(other)) ||
                (is<CatchAt>(end) &&
                    is<CatchAt>(other) &&
                    end.handler.position === other.handler.position &&
                    binding(end.error, other.error)) ||
                (is<Point>(end) && is<Point>(other) && points(end, other)))
        );
    }
}
