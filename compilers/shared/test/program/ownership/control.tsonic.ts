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
import type { ScopeMark } from "../../../src/core/storage/marks.js";
import { type borrow, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { Frames } from "../../../src/program/targets/control/frames.js";
import { frameBody, makerOf } from "../../../src/program/targets/selection/ready.js";
import { Stays } from "../../../src/program/targets/control/stays.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import { Call } from "../../../src/core/operations/call.js";
import { project, wholeEnd, type Retained } from "../../../src/program/targets/control/releases.js";
import { Place } from "../../../src/core/storage/place.js";
import { Pool } from "../../../src/core/storage/pool.js";
import { Run, type BodyPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { rootScope } from "../../../src/core/storage/marks.js";
import { Verified } from "../../../src/core/bodies/verified.js";
import type { Region } from "../../../src/program/targets/control/regions.js";
import { Actions } from "../../../src/program/targets/control/exits.js";
import { Flags, Initializations } from "../../../src/program/targets/control/flags.js";
import { failingTicketProgram } from "./ending.tsonic.js";
import { ticketProgram, ticketFacts, ticketBody } from "./ticket.tsonic.js";

function same(left: Answer, right: Answer): boolean {
    return is<Possible>(left) && is<Possible>(right) && left.route.same(right.route);
}

export function unknownBody(): boolean {
    const program = ticketProgram();
    const bodies = new BodyList(program);
    return project(program, bodies, bodies.count, createList<Retained>()).work(new Id<Action>(0));
}

export function ticketControl(mode: string): boolean {
    const program = ticketProgram();
    const bodies = new BodyList(program);
    const code = bodies.code(program, 0);
    let keep = createList<Retained>();
    if (mode !== "none") {
        appendRow<Retained>(keep, new Id<Action>(0));
    }
    if (mode === "all") {
        appendRow<Retained>(keep, new Id<Action>(1));
    }
    const p = project(program, bodies, 0, keep);
    for (let n: uint32 = 0; n < 2; n += 1) {
        const action = new Id<Action>(n);
        if (!p.work(action) || p.fails(action)) {
            return false;
        }
    }
    const awaitId = new Id<OperationRow>(11);
    const close = code.frame(code.at(code.starts(awaitId), 3)).close;
    if (!p.matters(close)) {
        return false;
    }
    const inner = p.region(new Id<ScopeMark>(4));
    if (inner === null || inner.first > 1 || inner.after !== 2) {
        return false;
    }
    const root = p.region(new Id<ScopeMark>(0));
    if (root === null || root.first !== 0 || root.after !== 1) {
        return false;
    }
    if (rowCount(root.cases) < 3) {
        return false;
    }
    let seen: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(root.cases); i += 1) {
        const item = rowAt(root.cases, i);
        if (item.number !== i || item.starts.count() === 0) {
            return false;
        }
        for (let j: uint32 = 0; j < item.starts.count(); j += 1) {
            const start: Id<Start> = item.starts.at(j);
            if (!same(item.answer, code.answer(start))) {
                return false;
            }
            seen += 1;
        }
    }
    return seen >= 3 && p.flags(new Id<ScopeMark>(0)).count() === 0 && p.changes(close).count() === 0;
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
    if (slot === null || frameBody(program, bodies, tick) !== null) {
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

function covers(region: Region, start: Id<Start>, answer: Answer): boolean {
    let matches: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const item = rowAt(region.cases, i);
        for (let j: uint32 = 0; j < item.starts.count(); j += 1) {
            if (!item.starts.at(j).same(start)) {
                continue;
            }
            if (!same(answer, item.answer)) {
                return false;
            }
            matches += 1;
        }
    }
    return matches === 1;
}

// Independently walk the published starts, including failed ends which
// already left their last scope and consequently have no more intervals.
export function recipients(mode: string, body: uint32): string {
    const program = failingTicketProgram();
    const bodies = new BodyList(program);
    const code = bodies.code(program, body);
    let kept = createList<Retained>();
    if (mode !== "none") {
        appendRow<Retained>(kept, new Id<Place>(0));
    }
    if (mode === "all") {
        for (let i: uint32 = 0; i < code.facts.actions.count(); i += 1) {
            appendRow<Retained>(kept, new Id<Action>(i));
        }
    }
    const p = project(program, bodies, body, kept);
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        if (p.fails(id) && wholeEnd(code, id) !== null) {
            return "fallible grant";
        }
    }
    const root: borrow<Region | null> = p.region(rootScope());
    if (root === null) {
        return "missing root";
    }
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
        if (!p.work(site.action) || !p.fails(site.action)) {
            return "missing end";
        }
        if (!same(code.action(site.action).failure, answer)) {
            return "different failure";
        }
        if (!covers(root, id, answer)) {
            return "missing case";
        }
        const to = code.route(answer.route).to;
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
    const step = f.releases.add(new Release(place, type, new ByFlag(test), true));
    const a = f.actions.add(new Action(scope, new RunEnd(step), null, never, empty));
    const pick = f.actions.add(new Action(scope, new Select(selected, a, null), null, never, empty));
    const other = f.releases.add(new Release(place, type, always, true));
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
    if (wholeEnd(code, a) !== null || wholeEnd(code, pick) !== null) {
        return false;
    }
    const actions = new Actions(program, code, kept, null);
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
    const projection = project(program, bodies, 0, createList<Retained>());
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
    return project(program, bodies, 0, keep).work(new Id<Action>(0));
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
