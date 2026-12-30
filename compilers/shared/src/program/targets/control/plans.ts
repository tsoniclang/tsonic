import { slotOf, useTake, type Verified } from "../../../core/bodies/verified.js";
import type { Child, ScopeRow } from "../../../core/bodies/links.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import {
    type Action as ProofAction,
    type ActionId,
    Always,
    ByFlag,
    EndRemaining,
    FailedEnd,
    type FlagId,
    CallerError,
    IfReady,
    Conditional,
    FirstStore,
    type Replacement,
    Install as Write,
    Occupied,
    Possible,
    Range,
    Replace,
    RunEnd,
    Select,
    type Start,
    type StartId,
} from "../../../core/bodies/release.js";
import { Declare, Store as Assignment, Update } from "../../../core/bodies/statements.js";
import { BindingRef, Enter, type Point, samePoint, ScopeRef, StatementRef } from "../../../core/bodies/structure.js";
import { ClosingBody, Raising } from "../../../core/bodies/ways.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { Cleanup as Duty } from "../../../core/storage/layout.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { Write as Store } from "../../../core/operations/transfer.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../../core/storage/slot.js";
import {
    type borrow,
    type owned,
    Error,
    is,
    move,
    type uint32,
    type mut,
    type ImplicitlyCopyable,
} from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../../platform/list.js";
import { insideAt } from "../../../types/domains/domains.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { siteOf, type SourceSite } from "../../rows/program.js";
import {
    Action,
    Arrive,
    Cleanup,
    EndOffer,
    EndRange,
    EndValue,
    Entry,
    EntryRoute,
    type Failure,
    General,
    GeneralRef,
    Guarded,
    Handler,
    InitialFlag,
    Install,
    InstallValue,
    NoWork,
    PassOn,
    Region,
    ReleaseStorage,
    type Step,
    StepRef,
    type Work,
} from "./cleanup.js";
import type { Departures } from "./departures.js";
import {
    Change,
    type Component,
    EntryKey,
    type FrameOccupancy,
    FrameOccupied,
    FrameVacant,
    Guard,
    Location,
} from "./events.js";
import type { Observations } from "./observations.js";
import { endedSlot } from "./storage.js";
import { CleanupPlan } from "./projection.js";

function scope(view: Observations, id: ScopeId): ScopeRef {
    const scopes: borrow<List<ScopeRow>> = view.code.body.structure().scopes;
    if (id.position < rowCount(scopes) && rowAt(scopes, id.position).proof.same(id)) {
        return new ScopeRef(view.owner, id.position);
    }
    for (let i: uint32 = 0; i < rowCount(scopes); i += 1) {
        if (rowAt(scopes, i).proof.same(id)) {
            return new ScopeRef(view.owner, i);
        }
    }
    throw new Error("Missing cleanup scope");
}

function bit(view: Observations, id: FlagId): Guard {
    return new Guard(scope(view, view.code.flag(id).scope), id.position);
}

// Read the prior state of the destination write. Preparation can also
// contain writes, so use the installation link in both phases.
export function frameOccupancy(view: Observations, at: Point): FrameOccupancy | null {
    const node = at.node;
    if (!view.selected.explicitFrames || !is<StatementRef>(node)) {
        return null;
    }
    const kind = rowAt(view.code.body.structure().statements, node.position).kind;
    if (!is<Assignment<Child> | Update<Child>>(kind)) {
        return null;
    }
    if (!samePoint(kind.install, at) && !samePoint(kind.replace, at)) {
        return null;
    }
    const point = view.point(kind.install);
    for (let i: uint32 = 0; i < view.points.count(point); i += 1) {
        const op = view.points.operation(point, i);
        const stored = view.code.facts.frameWrites.lookup(op.position, 0);
        if (stored !== null) {
            const prior = view.code.replacement(new Id<Replacement>(stored));
            if (is<Conditional>(prior)) {
                return bit(view, prior.flag);
            }
            return is<FirstStore>(prior) ? new FrameVacant() : new FrameOccupied();
        }
    }
    return null;
}

function before(exits: Departures, id: ActionId | StartId): List<Change> {
    let rows = createList<Change>();
    const changes = exits.flags().changes(id);
    for (let i: uint32 = 0; i < changes.count(); i += 1) {
        const change = exits.view.code.change(changes.at(i));
        const unless = change.unless;
        appendRow(
            rows,
            new Change(bit(exits.view, change.flag), change.value, unless === null ? null : bit(exits.view, unless)),
        );
    }
    return move(rows);
}

function origin(view: Observations, id: ActionId): SourceSite {
    const code: borrow<Verified> = view.code;
    const work = code.action(id).work;
    if (is<Write>(work)) {
        return siteOf(view.program, code.body.row(work.write).origin);
    }
    if (is<EndRemaining>(work)) {
        const live = code.remaining(work.parts).live;
        if (is<Range>(live)) {
            return siteOf(view.program, code.body.row(live.bounds).origin);
        }
    }
    const slot = endedSlot(code, id);
    if (slot !== null) {
        const name = code.body.slot(slot).name;
        if (name !== null) {
            return siteOf(view.program, name.origin);
        }
    }
    const tree = code.body.structure();
    return siteOf(view.program, rowAt(tree.statements, tree.root.position).site.origin);
}

function ending(request: Request, value: owned<Location>, type: TypeId): EndValue {
    const view: borrow<Observations> = request.exits.view;
    const end = view.program.cleanup(type);
    const form = view.selected.bodies.form(view.program, view.number);
    const mayWait = form.mayWaitAtEnd(view.program.types.kind(type), request.closing);
    return new EndValue(move(value), type, is<Duty>(end) ? end.hook : null, false, mayWait);
}

function install(view: Observations, row: Write): InstallValue {
    const at = view.point(view.code.body.structure().link(row.write).point);
    return new InstallValue(
        view.location(view.points.destination(row.place)),
        view.installSource(row),
        at,
        frameOccupancy(view, at),
    );
}

// An arm returns to its Select. A failure leaves that arm and must
// independently reach the installation before escaping the store.
class InstallPath implements ImplicitlyCopyable {
    readonly action: ActionId;
    readonly arm: boolean;

    constructor(action: ActionId, arm: boolean) {
        this.action = action;
        this.arm = arm;
    }
}

function follow(pending: mut<List<InstallPath>>, next: ActionId | null, arm: boolean): boolean {
    if (next === null) {
        return arm;
    }
    appendRow(pending, new InstallPath(next, arm));
    return true;
}

function matches(store: Store, install: Write): boolean {
    if (!store.place.same(install.place)) {
        return false;
    }
    const old = store.value;
    const value = install.value;
    if (is<Id<Slot>>(old)) {
        return is<Id<Slot>>(value) && old.same(value);
    }
    return !is<Id<Slot>>(value) && old.same(value);
}

// A statement in a finalizer has one write, but may have many starts.
// Each start owns its own pair of normal and exceptional installations.
// Stop at Install. The outer scope's work belongs to another entry.
class Installations {
    private owners: Uint32Vector;
    private arms: Uint32Vector;
    private writes: Uint32Vector;
    valid: boolean;

    constructor(exits: Departures) {
        const code: borrow<Verified> = exits.view.code;
        this.owners = zeros(code.actionCount());
        this.arms = zeros(code.actionCount());
        this.writes = zeros(code.startCount());
        this.valid = true;
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const at = code.start(id).site;
            const answer = code.answer(id);
            if (is<Replace>(at) && is<Possible>(answer)) {
                const first = code.route(answer.route).first;
                if (exits.view.homes.initial.owner(id) !== null) {
                    const store = code.body.row(at.write).operation;
                    const action = first === null ? null : code.action(first).work;
                    if (!is<Store>(store) || !is<Write>(action) || !matches(store, action)) {
                        this.valid = false;
                    }
                } else if (!this.connect(exits, id, at.write, first)) {
                    this.valid = false;
                }
            }
        }
    }

    private connect(
        this: mut<Installations>,
        exits: Departures,
        id: StartId,
        op: OperationId,
        first: ActionId | null,
    ): boolean {
        const code: borrow<Verified> = exits.view.code;
        const owner = exits.entry(id, 0).position + 1;
        const store = code.body.row(op).operation;
        let pending = createList<InstallPath>();
        if (!is<Store>(store) || !follow(pending, first, false)) {
            return false;
        }
        while (rowCount(pending) !== 0) {
            const step = popRow(pending);
            const next = step.action;
            const seen = this.owners.at(next.position);
            if (seen !== 0) {
                if (seen !== owner || (this.arms.at(next.position) !== 0) !== step.arm) {
                    return false;
                }
                continue;
            }
            this.owners.replace(next.position, owner);
            if (step.arm) {
                this.arms.replace(next.position, 1);
            }
            const action = code.action(next);
            const work = action.work;
            if (is<Write>(work)) {
                if (step.arm || !work.write.same(op) || !matches(store, work)) {
                    return false;
                }
                this.writes.replace(id.position, next.position + 1);
                continue;
            }
            if (!follow(pending, action.then, step.arm)) {
                return false;
            }
            if (is<Select>(work)) {
                follow(pending, work.yes, true);
                follow(pending, work.no, true);
            }
            const failure = action.failure;
            if (is<Possible>(failure) && !follow(pending, code.route(failure.route).first, false)) {
                return false;
            }
        }
        return this.writes.at(id.position) !== 0;
    }

    entry(view: Observations, action: ActionId): EntryKey {
        const position = this.owners.at(action.position);
        if (position === 0) {
            throw new Error("Installation has no store entry");
        }
        return new EntryKey(view.owner, position - 1);
    }

    value(view: Observations, id: StartId): InstallValue | null {
        const action = this.writes.at(id.position);
        if (action !== 0) {
            const work = view.code.action(new Id<ProofAction>(action - 1)).work;
            if (is<Write>(work)) {
                return install(view, work);
            }
        }
        return null;
    }
}

function duty(request: Request, id: ActionId): Work {
    const exits: borrow<Departures> = request.exits;
    const view: borrow<Observations> = exits.view;
    const code: borrow<Verified> = view.code;
    const work = code.action(id).work;
    if (is<Write>(work)) {
        return new Install(request.installs.entry(view, id));
    }
    const semantic = exits.actions.semantic(id);
    if (is<RunEnd>(work)) {
        const release = code.release(work.step);
        const place = view.location(view.points.destination(release.place));
        const root = place.root;
        if (!is<BindingRef>(root)) {
            throw new Error("Cleanup action has no local owner");
        }
        if (!semantic) {
            if (rowCount(place.path) === 0) {
                return new ReleaseStorage(root);
            }
            return new EndValue(move(place), release.type, null, true, false);
        }
        if (is<IfReady>(release.when)) {
            return new EndOffer(root);
        }
        return ending(request, move(place), release.type);
    }
    const slot = endedSlot(code, id);
    if (slot === null) {
        throw new Error("Cleanup action has no local owner");
    }
    const local = view.binding(slot);
    if (!semantic) {
        return new ReleaseStorage(local);
    }
    const type = code.body.slot(slot).type;
    if (is<EndRemaining>(work)) {
        const live = code.remaining(work.parts).live;
        if (is<Range>(live)) {
            const at = insideAt(view.program.types.kind(type));
            if (at === null) {
                throw new Error("Shortened collection has no element");
            }
            return new EndRange(
                local,
                view.point(code.body.structure().link(live.bounds).point),
                view.program.types.argument(type, at),
            );
        }
    }
    return ending(request, new Location(local, createList<Component>()), type);
}

class Segment implements ImplicitlyCopyable {
    readonly start: StartId;
    readonly key: EntryKey;
    readonly scope: ScopeRef | null;
    readonly first: ActionId | null;
    readonly after: ActionId | null;
    constructor(start: StartId, key: EntryKey, scope: ScopeRef | null, first: ActionId | null, after: ActionId | null) {
        this.start = start;
        this.key = key;
        this.scope = scope;
        this.first = first;
        this.after = after;
    }
}

function segment(exits: Departures, id: StartId, position: uint32): Segment {
    const code: borrow<Verified> = exits.view.code;
    const run = code.exits(id);
    const key = exits.entry(id, position);
    if (position > 0) {
        const row = code.exit(code.at(run, position - 1));
        return new Segment(id, key, scope(exits.view, row.scope), row.first, row.after);
    }
    const answer = code.answer(id);
    if (!is<Possible>(answer)) {
        throw new Error("No route through cleanup");
    }
    const first = code.route(answer.route).first;
    const owner = first === null ? null : scope(exits.view, code.action(first).scope);
    const after = run.count === 0 ? null : code.exit(code.at(run, 0)).first;
    return new Segment(id, key, owner, first, after);
}

function fallback(exits: Departures, id: StartId): Failure | null {
    const code: borrow<Verified> = exits.view.code;
    const answer = code.answer(id);
    if (is<Possible>(answer)) {
        const route = code.route(answer.route);
        const reason = route.reason;
        if (is<Raising>(reason) || (is<ClosingBody>(reason) && reason.error !== null)) {
            const from = code.start(id);
            const to = code.arrival(answer.route);
            if (
                is<CallerError>(route.to) &&
                from.waiting === null &&
                from.closing === null &&
                to.waiting === null &&
                to.closing === null
            ) {
                return new PassOn();
            }
            return new Handler();
        }
    }
    return null;
}

function equal(a: ActionId | null, b: ActionId | null): boolean {
    return a === null ? b === null : b !== null && a.same(b);
}

class Local {
    readonly ref: GeneralRef;
    // A guarded arm can end an async sequence even when both arms share a suffix.
    private memo: PairIndex;
    private onClose: PairIndex;

    constructor(ref: GeneralRef) {
        this.ref = ref;
        this.memo = new PairIndex();
        this.onClose = new PairIndex();
    }

    private append(this: mut<Local>, steps: mut<List<Step>>, step: owned<Step>): StepRef {
        const result = new StepRef(this.ref, rowCount(steps));
        appendRow<Step>(steps, move(step));
        return result;
    }

    // A verified branch rejoins the enclosing action's normal tail.
    // Its failed end instead owns the exact residual departure.
    bind(
        this: mut<Local>,
        request: Request,
        steps: mut<List<Step>>,
        head: ActionId | null,
        after: ActionId | null,
        rest: StepRef | null,
    ): StepRef | null {
        const exits: borrow<Departures> = request.exits;
        const code: borrow<Verified> = exits.view.code;
        let sequence = createList<Id<ProofAction>>();
        let at = head;
        while (at !== null && !equal(at, after)) {
            appendRow(sequence, at);
            at = code.action(at).then;
        }
        let next = rest;
        while (rowCount(sequence) > 0) {
            const id = popRow(sequence);
            if (!exits.actions.work(id)) {
                continue;
            }
            const suffix: uint32 = next === null ? 0 : next.position + 1;
            const existing = request.closing
                ? this.onClose.lookup(id.position, suffix)
                : this.memo.lookup(id.position, suffix);
            if (existing !== null) {
                next = new StepRef(this.ref, existing);
                continue;
            }
            const work = code.action(id).work;
            let result: StepRef;
            if (is<Select>(work)) {
                const yes = this.bind(request, steps, work.yes, null, next);
                const no = this.bind(request, steps, work.no, null, next);
                result = this.append(steps, new Guarded(bit(exits.view, work.flag), yes, no, next));
            } else {
                const loss = exits.failure(request.start, id);
                const action = new Action(
                    duty(request, id),
                    origin(exits.view, id),
                    before(exits, id),
                    next,
                    move(loss),
                );
                const done = this.append(steps, move(action));
                const when = is<RunEnd>(work) ? code.release(work.step).when : null;
                if (is<ByFlag>(when)) {
                    result = this.append(steps, new Guarded(bit(exits.view, when.flag), done, next, next));
                } else {
                    result = done;
                }
            }
            if (request.closing) {
                this.onClose.insert(id.position, suffix, result.position);
            } else {
                this.memo.insert(id.position, suffix, result.position);
            }
            next = result;
        }
        return next;
    }
}

class Request {
    readonly exits: borrow<Departures, exits>;
    readonly installs: borrow<Installations, installs>;
    readonly closing: boolean;
    readonly start: StartId;
    constructor(exits: Departures, installs: Installations, start: StartId) {
        this.exits = exits;
        this.installs = installs;
        const code: borrow<Verified> = exits.view.code;
        const answer = code.answer(start);
        this.closing =
            code.start(start).closing !== null ||
            (is<Possible>(answer) && is<ClosingBody>(code.route(answer.route).reason));
        this.start = start;
    }
}

function samples(steps: List<Step>, start: StepRef | null): List<Guard> {
    let rows = createList<Guard>();
    if (start === null) {
        return move(rows);
    }
    let stack = createList<StepRef>();
    appendRow(stack, start);
    let seen = new PairIndex();
    while (rowCount(stack) > 0) {
        const id = popRow(stack);
        if (seen.insert(0, id.position, 1) !== null) {
            continue;
        }
        const step = rowAt(steps, id.position);
        if (is<Guarded>(step)) {
            if (seen.insert(1, step.sample.position, 1) === null) {
                appendRow(rows, step.sample);
            }
            if (step.yes !== null) {
                appendRow(stack, step.yes);
            }
            if (step.no !== null) {
                appendRow(stack, step.no);
            }
        } else if (step.success !== null) {
            appendRow(stack, step.success);
        }
    }
    return move(rows);
}

function region(exits: Departures, position: uint32, ref: GeneralRef): Region {
    const view: borrow<Observations> = exits.view;
    const proof = rowAt(view.code.body.structure().scopes, position).proof;
    const flags = exits.flags().flags(proof);
    let rows = createList<InitialFlag>();
    for (let i: uint32 = 0; i < flags.count(); i += 1) {
        const id = flags.at(i);
        appendRow(
            rows,
            new InitialFlag(bit(view, id), view.code.flag(id).start, view.code.observed(id), view.code.rewritten(id)),
        );
    }
    const enter = exits.owners.enter(proof);
    return new Region(new ScopeRef(view.owner, position), enter === null ? null : view.point(enter), move(rows), ref);
}

function plans(rows: mut<List<List<Step>>>): List<General> {
    let reverse = createList<General>();
    while (rowCount(rows) > 0) {
        appendRow(reverse, new General(popRow(rows)));
    }
    let result = createList<General>();
    while (rowCount(reverse) > 0) {
        appendRow(result, popRow(reverse));
    }
    return move(result);
}

// Installations already proved both continuations install this write.
// A plain replacement does not introduce a fresh gap in ownership.
function occupied(code: Verified, op: OperationId): boolean {
    const starts = code.starts(op);
    let found = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = code.at(starts, i);
        const at = code.start(id).site;
        if (is<Replace>(at) && is<Possible>(code.answer(id))) {
            if (!at.write.same(op) || !is<Occupied>(code.replaced(id))) {
                return false;
            }
            found = true;
        }
    }
    return found;
}

// Count independent exits, including empty ones, and the whole ends
// they unconditionally select. Failure partway through an exit continues
// that exit in its own scope but can start a new one in an outer scope.
class Activations {
    private crossings: Uint32Vector;
    private ends: Uint32Vector;

    constructor(code: Verified) {
        this.crossings = zeros(code.body.scopeCount());
        this.ends = zeros(code.body.slotCount());
    }

    cross(this: mut<Activations>, code: Verified, start: StartId, index: uint32): void {
        const row = code.exit(code.at(code.exits(start), index));
        const site = code.start(start).site;
        if (is<FailedEnd>(site) && code.action(site.action).scope.same(row.scope)) {
            return;
        }
        const scope = row.scope.position;
        const paths = this.crossings.at(scope);
        this.crossings.replace(scope, paths + 1);
        let at = row.first;
        while (at !== null && !equal(at, row.after)) {
            const action = code.action(at);
            const work = action.work;
            at = action.then;
            if (!is<RunEnd>(work)) {
                continue;
            }
            const step = code.release(work.step);
            const place = code.body.place(step.place);
            const root = place.root;
            if (
                is<Always>(step.when) &&
                place.steps.count === 0 &&
                is<Id<Slot>>(root) &&
                code.body.slot(root).scope.same(row.scope)
            ) {
                const count = this.ends.at(root.position);
                this.ends.replace(root.position, count + 1);
            }
        }
    }

    whole(code: Verified, id: SlotId): boolean {
        const slot = code.body.slot(id);
        const exits = this.crossings.at(slot.scope.position);
        return (
            exits > 0 &&
            exits === this.ends.at(id.position) &&
            slot.content.owned() &&
            is<InputSlot | CaptureSlot>(slot.role)
        );
    }
}

// A transfer of the whole owner or one part breaks the interval even
// if a later store fills the hole. Occupied replacement preserves it.
function acquisitions(view: Observations, count: uint32, active: Activations): List<Enter | Point | null> {
    const code: borrow<Verified> = view.code;
    const tree = code.body.structure();
    let writes = zeros(code.body.slotCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        const uses = code.uses(id);
        for (let j: uint32 = 0; j < uses.count; j += 1) {
            const use = code.use(code.at(uses, j));
            if (use.action.same(useTake)) {
                const moved = slotOf(code, use.subject);
                if (moved !== null) {
                    writes.replace(moved.position, 2);
                }
            }
        }
        if (is<Store>(op)) {
            const place = code.body.place(op.place);
            const root = place.root;
            if (is<Id<Slot>>(root) && place.steps.count === 0) {
                const point = tree.link(id).point;
                const node = point.node;
                if (is<StatementRef>(node) && is<Declare<Child>>(rowAt(tree.statements, node.position).kind)) {
                    const prior = writes.at(root.position);
                    writes.replace(root.position, prior + 1);
                } else if (!occupied(code, id)) {
                    writes.replace(root.position, 2);
                }
            }
        }
    }
    let answer = createList<Enter | Point | null>();
    for (let i: uint32 = 0; i < count; i += 1) {
        let at: Enter | Point | null = null;
        if (i < rowCount(tree.bindings)) {
            const local = rowAt(tree.bindings, i);
            const declared = local.declaration;
            const changes = writes.at(local.slot.position);
            if (changes === 0 && active.whole(code, local.slot)) {
                at = new Enter();
            } else if (declared !== null && changes === 1) {
                const row = rowAt(tree.statements, declared.position);
                if (is<Declare<Child>>(row.kind) && row.kind.initial !== null && row.kind.binding.position === i) {
                    at = view.point(row.kind.complete);
                }
            }
        }
        appendRow<Enter | Point | null>(answer, at);
    }
    return move(answer);
}

// An ordered failure must be able to arrive after the remaining ends
// without entering them a second time. Only the disposition survives.
function arrivalKey(exits: Departures, arrivals: mut<List<boolean>>, pass: boolean): EntryKey {
    for (let i: uint32 = 0; i < rowCount(arrivals); i += 1) {
        if (rowAt(arrivals, i) === pass) {
            return new EntryKey(exits.view.owner, exits.entryCount + i);
        }
    }
    const key = new EntryKey(exits.view.owner, exits.entryCount + rowCount(arrivals));
    appendRow(arrivals, pass);
    return key;
}

export function bindPlan(exits: Departures, bindingCount: uint32): CleanupPlan | null {
    const view: borrow<Observations> = exits.view;
    const code: borrow<Verified> = view.code;
    const installs = new Installations(exits);
    if (!installs.valid) {
        return null;
    }
    let entries = createList<Entry>();
    let arrivals = createList<boolean>();
    let active = new Activations(code);
    let regions = createList<Region | null>();
    let locals = createList<Local>();
    let steps = createList<List<Step>>();
    for (let i: uint32 = 0; i < rowCount(code.body.structure().scopes); i += 1) {
        const ref = new GeneralRef(view.owner, i);
        appendRow(locals, new Local(ref));
        appendRow(steps, createList<Step>());
        appendRow<Region | null>(regions, region(exits, i, ref));
    }
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        if (!is<Possible>(code.answer(id)) || exits.view.homes.initial.owner(id) !== null) {
            continue;
        }
        const count = code.exits(id).count;
        const first: uint32 = count !== 0 && exits.entry(id, 0).position === exits.entry(id, 1).position ? 1 : 0;
        const request = new Request(exits, installs, id);
        for (let j: uint32 = first; j <= count; j += 1) {
            const part = segment(exits, id, j);
            if (j > 0) {
                active.cross(code, id, j - 1);
            }
            if (rowCount(entries) !== part.key.position) {
                return null;
            }
            let start: StepRef | null = null;
            let read = createList<Guard>();
            if (!equal(part.first, part.after)) {
                if (j === 0) {
                    const number = rowCount(locals);
                    appendRow(locals, new Local(new GeneralRef(view.owner, number)));
                    appendRow(steps, createList<Step>());
                }
                const owner = part.scope;
                if (owner === null) {
                    return null;
                }
                const index = j === 0 ? rowCount(locals) - 1 : owner.position;
                start = editRow(locals, index).bind(request, editRow(steps, index), part.first, part.after, null);
                read = samples(rowAt(steps, index), start);
            }
            const error = fallback(exits, id);
            let after = j === count ? exits.onward(id) : exits.entry(id, j + 1);
            if (after === null && j > 0 && start !== null && error !== null && is<FailedEnd>(code.start(id).site)) {
                after = arrivalKey(exits, arrivals, is<PassOn>(error));
            }
            const next: Arrive | EntryKey = after === null ? new Arrive() : after;
            const route = new EntryRoute(part.key, part.scope, start === null ? new NoWork() : start, next, error);
            const value = j === 0 ? installs.value(view, id) : null;
            // Every reference to this start enters at its first key, even
            // for a direct arrival, a failed end or a saved continuation.
            const changes = j === first ? before(exits, id) : createList<Change>();
            appendRow(entries, new Entry(route, move(read), move(changes), null, move(value)));
        }
    }
    if (rowCount(entries) !== exits.entryCount) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(arrivals); i += 1) {
        const key = new EntryKey(view.owner, rowCount(entries));
        const decision: Failure = rowAt(arrivals, i) ? new PassOn() : new Handler();
        const route = new EntryRoute(key, null, new NoWork(), new Arrive(), decision);
        appendRow(entries, new Entry(route, createList<Guard>(), createList<Change>(), null, null));
    }
    const all = new Cleanup(view.owner, move(entries), move(regions), plans(steps));
    return new CleanupPlan(move(all), acquisitions(view, bindingCount, active));
}
