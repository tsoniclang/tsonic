import { resumption } from "./signals.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Child, ScopeRow } from "../../../core/bodies/links.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import {
    type Action as ProofAction,
    type ActionId,
    ByFlag,
    EndRemaining,
    type FlagId,
    CallerError,
    IfReady,
    Install as Write,
    Lose,
    Possible,
    Range,
    Replace,
    RunEnd,
    Select,
    type Start,
    type StartId,
} from "../../../core/bodies/release.js";
import { Declare } from "../../../core/bodies/statements.js";
import { BindingRef, type Point, ScopeRef } from "../../../core/bodies/structure.js";
import { ClosingBody, Raising, Value } from "../../../core/bodies/ways.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { Cleanup as Duty } from "../../../core/storage/layout.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { Move, Write as Store } from "../../../core/operations/transfer.js";
import { Slot, type SlotId } from "../../../core/storage/slot.js";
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
import { Change, type Component, EntryKey, Guard, Location } from "./events.js";
import type { Observations } from "./observations.js";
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

function before(exits: Departures, id: ActionId | StartId): List<Change> {
    let rows = createList<Change>();
    const changes = exits.flags.changes(id);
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

function source(view: Observations, id: ActionId): SlotId | null {
    const code: borrow<Verified> = view.code;
    const work = code.action(id).work;
    if (is<RunEnd>(work)) {
        const root = code.body.place(code.release(work.step).place).root;
        if (is<Id<Slot>>(root)) {
            return root;
        }
    } else if (is<EndRemaining>(work)) {
        return code.remaining(work.parts).source;
    } else if (is<Lose>(work) && is<Value>(work.result)) {
        return work.result.slot;
    }
    return null;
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
    const slot = source(view, id);
    if (slot !== null) {
        const name = code.body.slot(slot).name;
        if (name !== null) {
            return siteOf(view.program, name.origin);
        }
    }
    const tree = code.body.structure();
    return siteOf(view.program, rowAt(tree.statements, tree.root.position).site.origin);
}

function ending(view: Observations, value: BindingRef, type: TypeId): EndValue {
    const end = view.program.cleanup(type);
    return new EndValue(new Location(value, createList<Component>()), type, is<Duty>(end) ? end.hook : null);
}

function install(view: Observations, row: Write): InstallValue {
    const value = row.value;
    const at = view.point(view.code.body.structure().link(row.write).point);
    return new InstallValue(view.location(row.place), is<Id<Slot>>(value) ? view.binding(value) : value, at);
}

function follow(pending: mut<List<ActionId>>, next: ActionId | null): void {
    if (next !== null) {
        appendRow(pending, next);
    }
}

// A statement in a finalizer has one write, but may have many starts.
// Each start owns its own pair of normal and exceptional installations.
// Stop at Install. The outer scope's work belongs to another entry.
class Installations {
    private owners: Uint32Vector;
    private writes: Uint32Vector;
    valid: boolean;

    constructor(exits: Departures) {
        const code: borrow<Verified> = exits.view.code;
        this.owners = zeros(code.actionCount());
        this.writes = zeros(code.startCount());
        this.valid = true;
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const at = code.start(id).site;
            const answer = code.answer(id);
            if (is<Replace>(at) && is<Possible>(answer)) {
                if (!this.connect(exits, id, at.write, code.route(answer.route).first)) {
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
        let pending = createList<ActionId>();
        follow(pending, first);
        while (rowCount(pending) !== 0) {
            const next = popRow(pending);
            const seen = this.owners.at(next.position);
            if (seen !== 0) {
                if (seen !== owner) {
                    return false;
                }
                continue;
            }
            this.owners.replace(next.position, owner);
            const action = code.action(next);
            const work = action.work;
            if (is<Write>(work)) {
                if (!work.write.same(op)) {
                    return false;
                }
                this.writes.replace(id.position, next.position + 1);
                continue;
            }
            follow(pending, action.then);
            if (is<Select>(work)) {
                follow(pending, work.yes);
                follow(pending, work.no);
            }
            const failure = action.failure;
            if (is<Possible>(failure)) {
                follow(pending, code.route(failure.route).first);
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

function duty(exits: Departures, installs: Installations, id: ActionId): Work {
    const view: borrow<Observations> = exits.view;
    const code: borrow<Verified> = view.code;
    const work = code.action(id).work;
    if (is<Write>(work)) {
        return new Install(installs.entry(view, id));
    }
    const slot = source(view, id);
    if (slot === null) {
        throw new Error("Cleanup action has no local owner");
    }
    const local = view.binding(slot);
    if (!exits.actions.semantic(id)) {
        return new ReleaseStorage(local);
    }
    if (is<RunEnd>(work)) {
        const release = code.release(work.step);
        if (is<IfReady>(release.when)) {
            return new EndOffer(local);
        }
        const end = view.program.cleanup(release.type);
        return new EndValue(view.location(release.place), release.type, is<Duty>(end) ? end.hook : null);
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
    return ending(view, local, type);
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
    private memo: PairIndex;

    constructor(ref: GeneralRef) {
        this.ref = ref;
        this.memo = new PairIndex();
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
            const existing = this.memo.lookup(id.position, suffix);
            if (existing !== null) {
                next = new StepRef(this.ref, existing);
                continue;
            }
            const work = code.action(id).work;
            let result: StepRef;
            if (is<Select>(work)) {
                const yes = this.bind(request, steps, work.yes, null, next);
                const no = this.bind(request, steps, work.no, null, next);
                result = this.append(steps, new Guarded(bit(exits.view, work.flag), yes, no));
            } else {
                const loss = exits.failure(request.start, id);
                const action = new Action(
                    duty(exits, request.installs, id),
                    origin(exits.view, id),
                    before(exits, id),
                    next,
                    move(loss),
                );
                const done = this.append(steps, move(action));
                const when = is<RunEnd>(work) ? code.release(work.step).when : null;
                if (is<ByFlag>(when)) {
                    result = this.append(steps, new Guarded(bit(exits.view, when.flag), done, next));
                } else {
                    result = done;
                }
            }
            this.memo.insert(id.position, suffix, result.position);
            next = result;
        }
        return next;
    }
}

class Request {
    readonly exits: borrow<Departures, exits>;
    readonly installs: borrow<Installations, installs>;
    readonly start: StartId;
    constructor(exits: Departures, installs: Installations, start: StartId) {
        this.exits = exits;
        this.installs = installs;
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
    const flags = exits.flags.flags(proof);
    let rows = createList<InitialFlag>();
    for (let i: uint32 = 0; i < flags.count(); i += 1) {
        const id = flags.at(i);
        appendRow(rows, new InitialFlag(bit(view, id), view.code.flag(id).start));
    }
    return new Region(new ScopeRef(view.owner, position), move(rows), ref);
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

// A scope-wide lifetime starts only after the declaration actually
// acquires the whole value. A departure transferring any of its parts
// or a further whole assignment rules out one uninterrupted lifetime.
function acquisitions(view: Observations, count: uint32): List<Point | null> {
    const code: borrow<Verified> = view.code;
    const tree = code.body.structure();
    let writes = zeros(code.body.slotCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (is<Move>(op)) {
            const moved = code.body.place(op.place).root;
            if (is<Id<Slot>>(moved)) {
                writes.replace(moved.position, 2);
            }
        } else if (is<Store>(op)) {
            const place = code.body.place(op.place);
            const root = place.root;
            if (is<Id<Slot>>(root) && place.steps.count === 0) {
                const prior = writes.at(root.position);
                writes.replace(root.position, prior + 1);
            }
        }
    }
    let answer = createList<Point | null>();
    for (let i: uint32 = 0; i < count; i += 1) {
        let at: Point | null = null;
        if (i < rowCount(tree.bindings)) {
            const local = rowAt(tree.bindings, i);
            const declared = local.declaration;
            if (declared !== null && writes.at(local.slot.position) === 1) {
                const row = rowAt(tree.statements, declared.position);
                if (is<Declare<Child>>(row.kind) && row.kind.initial !== null && row.kind.binding.position === i) {
                    at = view.point(row.kind.complete);
                }
            }
        }
        appendRow<Point | null>(answer, at);
    }
    return move(answer);
}

export function bindPlan(exits: Departures, bindingCount: uint32): CleanupPlan | null {
    const view: borrow<Observations> = exits.view;
    const code: borrow<Verified> = view.code;
    const installs = new Installations(exits);
    if (!installs.valid) {
        return null;
    }
    let entries = createList<Entry>();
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
        if (!is<Possible>(code.answer(id))) {
            continue;
        }
        const count = code.exits(id).count;
        const first: uint32 = count !== 0 && exits.entry(id, 0).position === exits.entry(id, 1).position ? 1 : 0;
        const request = new Request(exits, installs, id);
        for (let j: uint32 = first; j <= count; j += 1) {
            const part = segment(exits, id, j);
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
            const after = j === count ? exits.onward(id) : exits.entry(id, j + 1);
            const next: Arrive | EntryKey = after === null ? new Arrive() : after;
            const route = new EntryRoute(
                part.key,
                part.scope,
                start === null ? new NoWork() : start,
                next,
                fallback(exits, id),
            );
            const value = j === 0 ? installs.value(view, id) : null;
            const changes = j === first && resumption(code, id) ? before(exits, id) : createList<Change>();
            appendRow(entries, new Entry(route, move(read), move(changes), null, move(value)));
        }
    }
    const all = new Cleanup(view.owner, move(entries), move(regions), plans(steps));
    return new CleanupPlan(move(all), acquisitions(view, bindingCount));
}
