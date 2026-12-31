import { createText, appendText, finishText } from "../../../src/platform/unicode.js";
import { Id } from "../../../src/base/identity/id.js";
import {
    Action,
    ByFlag,
    Flag,
    FlagChange,
    Release,
    RunEnd,
    Select,
    always,
    Start,
    Possible,
    type Answer,
    FailedEnd,
    CallerError,
    Closer,
} from "../../../src/core/bodies/release.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { BindingRef } from "../../../src/core/bodies/structure.js";
import { type borrow, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { Frames } from "../../../src/program/targets/control/frames.js";
import { frameBody, makerOf } from "../../../src/program/targets/selection/ready.js";
import { Stays } from "../../../src/program/targets/selection/stays.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import { Call } from "../../../src/core/operations/call.js";
import { Host, type SelectedBody } from "../../../src/program/targets/control/bodies.js";
import {
    Action as CleanupAction,
    type Cleanup,
    EndValue,
    Ordered,
    OrderedStart,
    StepRef,
} from "../../../src/program/targets/control/cleanup.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Closing, type Departure, Finish, Raise } from "../../../src/program/targets/control/events.js";
import { readingSelection } from "../bodies/coverage.tsonic.js";
import { Place } from "../../../src/core/storage/place.js";
import { Pool } from "../../../src/core/storage/pool.js";
import { Run, type BodyPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { rootScope } from "../../../src/core/storage/marks.js";
import { Verified } from "../../../src/core/bodies/verified.js";
import {
    Actions,
    ActionScope,
    Flags,
    Initializations,
    type Retained,
} from "../../../src/program/targets/control/exits.js";
import { failingTicketAssembly, failingTicketProgram } from "./ending.tsonic.js";
import { ticketAssembly, ticketProgram, ticketFacts, ticketBody } from "./ticket.tsonic.js";

function same(left: Answer, right: Answer): boolean {
    return is<Possible>(left) && is<Possible>(right) && left.route.same(right.route);
}

export function unknownBody(): boolean {
    let assembly = ticketAssembly();
    const selection = readingSelection(assembly, 0);
    const body = selection.body(selection.facts.bodies.count, new Host());
    return body.canSuspend;
}

function planFor(body: SelectedBody, mode: string): Cleanup {
    let kept = createList<BindingRef>();
    const count: uint32 = mode === "none" ? 0 : mode === "one" ? 1 : rowCount(body.bindings);
    for (let i: uint32 = 0; i < count; i += 1) {
        appendRow(kept, new BindingRef(body.owner, i));
    }
    return body.cleanup(kept, null);
}

export function ticketControl(mode: string): boolean {
    let assembly = ticketAssembly();
    const selection = readingSelection(assembly, 0);
    const body = selection.body(0, new Host());
    const plan = planFor(body, mode);
    const root = rowAt(plan.regions, 0);
    if (root === null || !is<Ordered>(root.form) || rowCount(root.initial) !== 0 || rowCount(root.form.ends) !== 1) {
        return false;
    }
    const end = rowAt(root.form.ends, 0);
    if (end.fails || !is<EndValue>(end.work) || !is<BindingRef>(end.work.value.root)) {
        return false;
    }
    const name = body.binding(end.work.value.root).name;
    if (name === null || name !== "ticket") {
        return false;
    }
    let seen: uint32 = 0;
    let closes: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(plan.entries); i += 1) {
        const entry = rowAt(plan.entries, i);
        const scope = entry.scope;
        const step = entry.start;
        if (entry.key.position !== i || entry.key.owner.serial !== body.owner.serial) {
            return false;
        }
        if (scope !== null && scope.position === 0 && is<OrderedStart>(step)) {
            if (step.index !== 0 || entry.onFailure !== null) {
                return false;
            }
            seen += 1;
        } else if (scope !== null && scope.position === 4 && is<StepRef>(step)) {
            const action = rowAt(rowAt(plan.generals, step.plan.position).steps, step.position);
            if (
                !is<CleanupAction>(action) ||
                action.failure !== null ||
                !is<EndValue>(action.work) ||
                !is<BindingRef>(action.work.value.root) ||
                action.work.value.root.position !== 4 ||
                rowCount(entry.changes) !== 0
            ) {
                return false;
            }
            closes += 1;
        }
    }
    return seen === 3 && closes === 1;
}

export function tickFrame(): boolean {
    const program = ticketProgram();
    const bodies = new BodyList(program);
    const code = bodies.code(program, 0);
    const call = new Id<OperationRow>(10);
    const tick = code.body.row(call).operation;
    if (!is<Call>(tick)) {
        return false;
    }
    const slot = tick.result;
    if (slot === null || frameBody(program, bodies, tick.target) !== null) {
        return false;
    }
    const source = makerOf(code.body, new Fillers(code.body), slot);
    if (source === null || !source.same(call)) {
        return false;
    }
    const frames = new Frames(program, bodies);
    const stays = new Stays(code);
    return stays.inside(program, call) && !frames.inside(0, call) && frames.circle(0) === null;
}

// Distinct apparent completions may share a failed-end continuation.
// The same recipient must always lead to the same remaining work.
function covers(plan: Cleanup, closing: boolean): boolean {
    let key: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(plan.entries); i += 1) {
        const entry = rowAt(plan.entries, i);
        const failed: borrow<Departure | null> = entry.onFailure;
        if (failed === null || closing !== is<Closing>(failed.pending.reason)) {
            continue;
        }
        const target = rowAt(plan.entries, failed.entry.position);
        if (
            !is<OrderedStart>(entry.start) ||
            !is<Finish>(failed.arrival) ||
            failed.pending.payload === null ||
            (!closing && !is<Raise>(failed.pending.reason)) ||
            closing !== (rowCount(failed.context.closing) !== 0) ||
            failed.entry.owner.serial !== plan.owner.serial ||
            target.key.position !== failed.entry.position ||
            (key !== null && key !== failed.entry.position)
        ) {
            return false;
        }
        key = failed.entry.position;
    }
    return key !== null;
}

export function recipients(mode: string, body: uint32): string {
    let assembly = failingTicketAssembly();
    const selection = readingSelection(assembly, 0);
    const plan = planFor(selection.body(body, new Host()), mode);
    const program: borrow<Program> = assembly.program;
    const code = selection.facts.bodies.code(program, body);
    const root = rowAt(plan.regions, 0);
    if (root === null || !is<Ordered>(root.form) || rowCount(root.form.ends) !== 1 || !rowAt(root.form.ends, 0).fails) {
        return "missing fallible end";
    }
    const actions = new Actions(program, code, createList<Retained>(), new ActionScope(selection.facts, body));
    let report = createText();
    let first = true;
    for (let i: uint32 = 0; i < code.facts.starts.count(); i += 1) {
        const id = new Id<Start>(i);
        const answer = code.answer(id);
        if (!is<Possible>(answer)) {
            continue;
        }
        const site = code.start(id).site;
        if (!is<FailedEnd>(site)) {
            continue;
        }
        if (!actions.work(site.action) || !actions.fails(site.action)) {
            return "missing end";
        }
        if (!same(code.action(site.action).failure, answer)) {
            return "different failure";
        }
        const to = code.route(answer.route).to;
        if (!covers(plan, is<Closer>(to))) {
            return "missing case";
        }
        if (!first) {
            appendText(report, ",");
        }
        first = false;
        if (is<CallerError>(to)) {
            appendText(report, "caller");
        } else if (is<Closer>(to) && to.error !== null) {
            appendText(report, "closer");
        } else {
            return "wrong recipient";
        }
    }
    return finishText(report);
}

// Exercise the two internal tables before publication. No target receives
// this isolated action graph. Equal numeric ids are in different domains.
export function storage(mode: string): boolean {
    const program = ticketProgram();
    const body = ticketBody();
    let f = ticketFacts();
    const scope = rootScope();
    const never = f.actions.at(new Id<Action>(0)).failure;
    const empty = new Run<FlagChange, VerifiedPool>(0, 0);
    const guard = f.flags.add(new Flag(scope, false, empty));
    const selected = f.flags.add(new Flag(scope, false, empty));
    const test = f.flags.add(new Flag(scope, false, empty));
    const at = new Id<Start>(0);
    const clear = f.changes.add(new FlagChange(at, null, guard, false));
    const set = f.changes.add(new FlagChange(at, guard, test, true));
    const type = body.slot(body.at(body.inputs, 0)).type;
    const place = new Id<Place>(0);
    const step = f.releases.add(new Release(place, type, new ByFlag(test), true, false));
    const a = f.actions.add(new Action(scope, new RunEnd(step), null, never, empty));
    const pick = f.actions.add(new Action(scope, new Select(selected, a, null), null, never, empty));
    const other = f.releases.add(new Release(place, type, always, true, false));
    const b = f.actions.add(new Action(scope, new RunEnd(other), null, never, empty));
    const code = new Verified(move(body), move(f));
    let kept = createList<Retained>();
    if (mode === "action" || mode === "all") {
        appendRow<Retained>(kept, a);
    }
    if (mode === "type" || mode === "all") {
        appendRow<Retained>(kept, type);
    }
    if (mode === "place" || mode === "all") {
        appendRow<Retained>(kept, place);
    }
    const actions = new Actions(program, code, kept, null);
    if (actions.semantic(a) || actions.semantic(pick)) {
        return false;
    }
    const flags = new Flags(code, actions, new Initializations(code));
    const needed = mode !== "none";
    if (actions.work(a) !== needed || actions.work(pick) !== needed) {
        return false;
    }
    if (actions.work(b) !== (needed && mode !== "action")) {
        return false;
    }
    if (!actions.work(new Id<Action>(0)) || !actions.work(new Id<Action>(1))) {
        return false;
    }
    const changes = flags.changes(at);
    if (!needed) {
        return changes.count() === 0 && flags.flags(scope).count() === 0;
    }
    return (
        flags.flags(scope).count() === 3 &&
        flags.flags(scope).at(0).same(guard) &&
        changes.count() === 2 &&
        changes.at(0).same(set) &&
        changes.at(1).same(clear)
    );
}

// Both clears consume the old state. With U set, only U clears. Without U both clear.
export function afterClear(old: boolean): boolean {
    const program = ticketProgram();
    let facts = ticketFacts();
    const scope = rootScope();
    const empty = new Run<FlagChange, VerifiedPool>(0, 0);
    const u = facts.flags.add(new Flag(scope, old, empty));
    const f = facts.flags.add(new Flag(scope, true, empty));
    const at = new Id<Start>(0);
    facts.changes.add(new FlagChange(at, null, u, false));
    facts.changes.add(new FlagChange(at, u, f, false));
    const never = facts.actions.at(new Id<Action>(0)).failure;
    facts.actions.add(new Action(scope, new Select(f, new Id<Action>(0), null), null, never, empty));
    const code = new Verified(ticketBody(), move(facts));
    const flags = new Flags(code, new Actions(program, code, createList<Retained>(), null), new Initializations(code));
    const changes = flags.changes(at);
    let presence = old;
    let result = true;
    for (let i: uint32 = 0; i < changes.count(); i += 1) {
        const change = code.change(changes.at(i));
        if (change.unless !== null && presence) {
            continue;
        }
        if (change.flag.same(u)) {
            presence = change.value;
        }
        if (change.flag.same(f)) {
            result = change.value;
        }
    }
    if (presence || changes.count() !== 2) {
        return !old;
    }
    return result;
}

// The next packed table starts exactly where these out-of-body ids point.
export function unknownAction(): boolean {
    const program = ticketProgram();
    const bodies = new BodyList(program);
    const count = bodies.code(program, 0).actionCount();
    const projection = new Actions(program, bodies.code(program, 0), createList<Retained>(), null);
    return projection.work(new Id<Action>(count));
}

export function unknownCall(): boolean {
    const program = failingTicketProgram();
    const bodies = new BodyList(program);
    const count = bodies.code(program, 0).body.operationCount();
    const frames = new Frames(program, bodies);
    return frames.inside(0, new Id<OperationRow>(count));
}

export function unknownRetention(place: boolean): boolean {
    const program = ticketProgram();
    const bodies = new BodyList(program);
    const code = bodies.code(program, 0);
    let keep = createList<Retained>();
    if (place) {
        appendRow<Retained>(keep, new Id<Place>(code.body.placeCount()));
    } else {
        appendRow<Retained>(keep, new Id<Action>(code.actionCount()));
    }
    return new Actions(program, code, keep, null).work(new Id<Action>(0));
}

export function runRead(first: uint32, count: uint32, position: uint32, copy: boolean): uint32 {
    let pool = new Pool<BodyPool>();
    pool.single(new Id<OperationRow>(13));
    pool.single(new Id<OperationRow>(17));
    const run = new Run<OperationRow, BodyPool>(first, count);
    if (!copy) {
        return pool.at(run, position).position;
    }
    let other = new Pool<BodyPool>();
    const copied = other.copyRun(pool, run);
    return copied.count === 0 ? other.count() : other.at(copied, position).position;
}
