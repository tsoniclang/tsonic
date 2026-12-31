import type { Uint32Vector } from "@base/identity/uint32-vector";
import { samePoint, BindingRef } from "@core/bodies/structure";
import type { Point } from "@core/bodies/structure";
import { is, Error } from "@platform/core";
import type { uint32, mut, borrow, ImplicitlyCopyable } from "@platform/core";
import { appendRow, popRow, rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import { signalCompleted, signalFailed } from "@program/targets/control/bodies";
import type { SelectedBody } from "@program/targets/control/bodies";
import {
    EnterCleanup,
    OrderedStart,
    StepRef,
    EndValue,
    Guarded,
    Install,
    Ordered,
} from "@program/targets/control/cleanup";
import type { Cleanup, Region, Action, Work, InstallValue, Step, Entry } from "@program/targets/control/cleanup";
import { EntryKey, Guard, Path, Raise } from "@program/targets/control/events";
import type { Departure, Event, Outcome } from "@program/targets/control/events";
import { runtimeCall2 } from "../adapters/apply.js";
import { guard, applyChanges, protectProved, sampled, endRaises, writeEnd, orderedEnd } from "./ends.js";
import { Installation, passThrough, inGroup, GroupedOutcome, grouped, outside, arrive, defer } from "./route.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { reference, member, truth, take, method0, method1, invoke1, typeValue } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { Snapshot, ActiveRow, DeferredExit } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import { handled, disposition, leavesRoutine } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import { movedOut } from "../slots/moved.js";
import { partHome } from "../slots/split.js";
import { updatePart } from "../values/packed.js";
import { flagField } from "../frame/held.js";
import { runtimeFromnative, runtimeFillplace } from "../../runtime/catalog.js";
import { Binding, temporary } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { Variable, Assign, If, Protect, Evaluate, Handler } from "../../tree/statement.js";

export function projectCleanup(body: SelectedBody, retained: List<BindingRef>, through: Uint32Vector): Cleanup {
    return body.cleanup(retained, through);
}

export function initializeFlags(reading: Reading, frame: mut<Frame>, suspended: boolean): void {
    for (let i: uint32 = 0; i < rowCount(reading.cleanup.regions); i += 1) {
        const region = rowAt(reading.cleanup.regions, i);
        if (region === null) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.initial); j += 1) {
            const initial = rowAt(region.initial, j);
            const key = initial.guard;
            if (suspended) {
                const self = frame.link.tree.addExpression(receiver);
                const flag = member(frame.link.tree, self, flagField(key.scope.position, key.position));
                frame.flags.insert(key.scope.position, key.position, flag.position);
            } else if (region.enter !== null || !initial.initialRead) {
                const name = frame.link.tree.bindings.add(temporary("occupied", 1));
                const type = frame.link.plain(intrinsicBool);
                frame.statement(new Variable(name, type, null));
                const flag = reference(frame.link.tree, name);
                frame.flags.insert(key.scope.position, key.position, flag.position);
            } else {
                const value = truth(frame.link.tree, initial.value);
                const flag = frame.temporary(value, false);
                frame.flags.insert(key.scope.position, key.position, flag.position);
            }
        }
    }
}

export function enterCleanup(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
    stop: EntryKey | null,
): void {
    const failure = rowAt(reading.cleanup.entries, departure.entry.position).failure;
    entryBlock(reading, frame, is<EnterCleanup>(failure) ? failure.entry : departure.entry, installation, stop);
}

export function entryBlock(
    reading: Reading,
    frame: mut<Frame>,
    key: EntryKey,
    installation: Installation | null,
    stop: EntryKey | null,
): void {
    let next = reading.cleanup.first(key);
    while (is<EntryKey>(next) && (stop === null || stop.position !== next.position)) {
        const item = rowAt(reading.cleanup.entries, next.position);

        for (let i: uint32 = 0; i < rowCount(item.sample); i += 1) {
            const sample = rowAt(item.sample, i);
            const original = guard(frame, sample);
            const snapshot = frame.temporary(original, false);
            appendRow(frame.samples, new Snapshot(sample, snapshot));
        }
        applyChanges(frame, item.changes);
        const work = item.start;
        if (is<OrderedStart>(work)) {
            writeOrdered(reading, frame, item, work, installation);
        } else if (is<StepRef>(work)) {
            writeStep(reading, frame, work, installation);
        }
        for (let i: uint32 = 0; i < rowCount(item.sample); i += 1) {
            popRow(frame.samples);
        }
        next = item.success;
    }
}

export function enterScope(frame: mut<Frame>, region: Region | null, point: Point): boolean {
    if (region === null || region.enter === null || !samePoint(region.enter, point)) {
        return false;
    }
    let written = false;
    for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
        const initial = rowAt(region.initial, i);
        if (!initial.initialRead) {
            continue;
        }
        written = true;
        const value = truth(frame.link.tree, initial.value);
        const flag = guard(frame, initial.guard);
        frame.statement(new Assign(flag, value));
    }
    return written;
}

class Finished implements ImplicitlyCopyable {}

type Remaining = Installation | Finished | null;

function atJoin(step: StepRef, stop: StepRef | null): boolean {
    return (
        stop !== null &&
        step.plan.owner.serial === stop.plan.owner.serial &&
        step.plan.position === stop.plan.position &&
        step.position === stop.position
    );
}

function writeUntil(
    reading: Reading,
    frame: mut<Frame>,
    start: StepRef | null,
    stop: StepRef | null,
    installation: Installation | null,
): Remaining {
    let current = start;
    let remaining = installation;
    while (current !== null) {
        if (atJoin(current, stop)) {
            return remaining;
        }
        const steps: borrow<List<Step>> = rowAt(reading.cleanup.generals, current.plan.position).steps;
        const step = rowAt(steps, current.position);
        if (is<Guarded>(step)) {
            const test = sampled(frame, step.sample);
            const join = step.join;
            frame.begin();
            const yes = writeUntil(reading, frame, step.yes, join, remaining);
            const passing = frame.end();
            frame.begin();
            const no = writeUntil(reading, frame, step.no, join, remaining);
            const failing = frame.end();
            if (is<Finished>(yes) || !compatible(yes, no)) {
                const left = finishArm(reading, frame, passing, join, yes);
                const right = finishArm(reading, frame, failing, join, no);
                frame.statement(new If(test, left, right));
                return new Finished();
            }
            frame.statement(new If(test, passing, failing));
            current = join;
            remaining = yes;
        } else {
            remaining = writeAction(reading, frame, step, remaining);
            current = step.success;
        }
    }
    return new Finished();
}

function compatible(yes: Remaining, no: Remaining): boolean {
    if (yes === null || no === null) {
        return yes === null && no === null;
    }
    return (
        is<Installation>(yes) &&
        is<Installation>(no) &&
        yes.empty === no.empty &&
        (yes.optional === null) === (no.optional === null)
    );
}

function finishArm(reading: Reading, frame: mut<Frame>, body: Block, join: StepRef | null, state: Remaining): Block {
    if (is<Finished>(state) || join === null) {
        return body;
    }
    frame.begin();
    frame.include(body);
    writeUntil(reading, frame, join, null, state);
    return frame.end();
}

// A pass-through end can still leave the routine. Immediate tasks deliver that failure in the task.
function needsHandler(reading: Reading, frame: mut<Frame>, failure: Departure | null): boolean {
    if (failure === null) {
        return false;
    }
    if (leavesRoutine(failure)) {
        frame.raises = true;
    }
    return !passThrough(reading, frame, failure);
}

function writeAction(
    reading: Reading,
    frame: mut<Frame>,
    step: Action,
    installation: Installation | null,
): Installation | null {
    applyChanges(frame, step.before);
    const failure: borrow<Departure | null> = step.failure;
    const work: borrow<Work> = step.work;
    // The type can fail at its end, and the plan has proved that this value does not.
    const loud = frame.loud;
    const proved = failure === null && !is<Install>(work) && endRaises(reading, frame, work);
    const catches = needsHandler(reading, frame, failure);
    if (proved || catches) {
        frame.begin();
    }
    let remaining = installation;
    if (is<Install>(work)) {
        const value: borrow<InstallValue | null> = rowAt(reading.cleanup.entries, work.entry.position).install;
        if (value === null) {
            throw new Error("Install step without prepared value");
        }
        install(reading, frame, value, installation);
        remaining = null;
    } else {
        const empty = writeEnd(reading, frame, work, step.site, installation);
        // The end of the old value says whether Mojo sees that the place is empty.
        const old = is<EndValue>(work) && work.hook === null;
        if (installation !== null && (empty || old)) {
            remaining = new Installation(installation.place, installation.value, installation.pointer, empty, null);
        }
    }
    if (failure !== null && catches) {
        const body = frame.end();
        const handler = onFailure(reading, frame, failure, remaining);
        frame.statement(new Protect(body, handler, null));
    }
    if (proved) {
        const body = frame.end();
        protectProved(frame, body);
        frame.loud = loud;
    }
    return remaining;
}

export function writeStep(reading: Reading, frame: mut<Frame>, at: StepRef, installation: Installation | null): void {
    writeUntil(reading, frame, at, null, installation);
}

export function writeOrdered(
    reading: Reading,
    frame: mut<Frame>,
    entry: Entry,
    start: OrderedStart,
    installation: Installation | null,
): void {
    const scope = entry.scope;
    if (scope === null) {
        throw new Error("Ordered cleanup without scope");
    }
    const terminal = frame.terminal;
    if (terminal !== null && terminal.position === scope.position) {
        return;
    }
    const region = rowAt(reading.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        throw new Error("Missing ordered cleanup region");
    }
    const failure: borrow<Departure | null> = entry.onFailure;
    const catches = needsHandler(reading, frame, failure);
    if (catches) {
        frame.begin();
    }
    suffix(reading, frame, region.form, start.index, installation);
    if (failure !== null && catches) {
        const body = frame.end();
        const handler = onFailure(reading, frame, failure, installation);
        frame.statement(new Protect(body, handler, null));
    }
}

function suffix(
    reading: Reading,
    frame: mut<Frame>,
    order: Ordered,
    start: uint32,
    installation: Installation | null,
): void {
    for (let i = start; i < rowCount(order.ends); i += 1) {
        const end = rowAt(order.ends, i);
        const protect = end.fails && i + 1 < rowCount(order.ends);
        if (protect) {
            frame.begin();
        }
        const flag = end.condition;
        if (flag !== null) {
            frame.begin();
        }
        applyChanges(frame, end.before);
        orderedEnd(reading, frame, end, installation);
        if (flag !== null) {
            const body = frame.end();
            const condition = sampled(frame, flag);
            frame.statement(new If(condition, body, null));
        }
        if (protect) {
            const body = frame.end();
            frame.begin();
            suffix(reading, frame, order, i + 1, installation);
            const rest = frame.end();
            frame.statement(new Protect(body, null, rest));
            return;
        }
    }
}

export function onFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
): Handler {
    return caughtFailure(reading, frame, departure, installation, null);
}

// An error of Mojo becomes the Failure of the program where the handler uses it, with the place of the call. A handler that
// does not use its error has no name for it.
export function caughtFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure | Event,
    installation: Installation | null,
    native: ExpressionId | null,
): Handler {
    frame.loud += 1;
    const name = frame.link.tree.bindings.add(new Binding(native === null ? "failure" : "error"));
    let failure = reference(frame.link.tree, name);
    if (native !== null) {
        const moved = take(frame.link.tree, failure);
        failure = runtimeCall2(frame.link, runtimeFromnative, moved, native);
    }
    const outer = frame.failureRead;
    frame.failureRead = false;
    frame.begin();
    if (is<Departure>(departure)) {
        depart(reading, frame, departure, installation, failure);
    } else {
        groupTransfer(reading, frame, departure, new GroupedOutcome(signalFailed, failure, false));
    }
    const recovery = frame.end();
    const read = frame.failureRead;
    frame.failureRead = outer;
    return new Handler(read ? name : null, recovery);
}

export function complete(reading: Reading, frame: mut<Frame>, point: Point): void {
    const event = eventAt(reading.body, point);
    if (!event.reachable) {
        return;
    }
    const edges = outcomesAt(event, frame.contextAt(event));
    if (edges.completed !== null && grouped(reading, frame, event)) {
        groupTransfer(reading, frame, event, new GroupedOutcome(signalCompleted, null, event.resumesWaiting));
        return;
    }
    follow(reading, frame, edges.completed);
    if (edges.completed !== null) {
        handled(reading, frame, event, signalCompleted, disposition(edges.completed));
    }
}

export function depart(
    reading: Reading,
    frame: mut<Frame>,
    exit: Departure,
    installation: Installation | null,
    failure: ExpressionId | null,
): void {
    const outer = frame.context;
    const rest = failure === null ? outside(reading, frame, exit) : null;
    enterCleanup(reading, frame, exit, installation, rest);
    if (rest !== null) {
        frame.context = outer;
        defer(frame, new DeferredExit(rest, exit.pending, exit.arrival, outer));
        return;
    }
    if (is<Raise>(exit.pending.reason) && leavesRoutine(exit)) {
        frame.raises = true;
    }
    arrive(reading, frame, exit.arrival, exit.pending, failure);
    frame.context = outer;
}

export function follow(reading: Reading, frame: mut<Frame>, edge: Outcome | null): void {
    if (edge !== null && is<Path>(edge)) {
        depart(reading, frame, edge.transfer, null, null);
    }
}

export function groupTransfer(reading: Reading, frame: mut<Frame>, event: Event, outcome: GroupedOutcome): void {
    const signal = outcome.signal;
    const selector = rowAt(frame.nativeRoutes, rowCount(frame.nativeRoutes) - 1).selector;
    const groups = reading.cleanup.nativeGroups(event);
    const outer = frame.context;
    let rest: Block | null = null;
    for (let i = rowCount(groups); i > 0; i -= 1) {
        const group = rowAt(groups, i - 1);
        frame.context = new ActiveRow(event.point, group.representative);
        const edge: borrow<Outcome | null> = signal.outcome(event.at(group.representative));
        frame.begin();
        if (edge !== null) {
            frame.emission.handle(event, group, signal, disposition(edge));
            if (is<Path>(edge)) {
                if (outcome.resumes) {
                    enterCleanup(reading, frame, edge.transfer, null, null);
                } else {
                    depart(reading, frame, edge.transfer, null, outcome.failure);
                }
            }
        }
        const body = frame.end();
        frame.context = outer;
        if (rest === null || (body.count === 0 && rest.count === 0)) {
            rest = body;
            continue;
        }
        const selected = inGroup(frame, event, group, selector);
        frame.begin();
        frame.statement(new If(selected, body, rest));
        rest = frame.end();
    }
    if (rest !== null) {
        frame.include(rest);
    }
}

// The selected path can skip a payload end for a known null. Its native container still exists.
function endEmpty(frame: mut<Frame>, work: InstallValue, installation: Installation): void {
    const optional = installation.optional;
    if (optional === null) {
        return;
    }
    const occupied = work.occupied;
    const owner = movedOut(frame.link, optional, installation.place);
    const end = method0(frame.link.tree, owner, "deinit_assert_empty");
    const finish = new Evaluate(end, true);
    if (is<Guard>(occupied)) {
        const test = sampled(frame, occupied);
        frame.begin();
        frame.statement(finish);
        const branch = frame.end();
        frame.statement(new If(test, branch, null));
    } else if (occupied) {
        frame.statement(finish);
    }
}

export function install(
    reading: Reading,
    frame: mut<Frame>,
    work: InstallValue,
    installation: Installation | null,
): void {
    if (installation === null) {
        throw new Error("Install outside its selected replacement");
    }
    const target = installation.place;
    const given = installation.value;
    const root = work.destination.root;
    const part = partHome(frame, work.destination);
    if (part !== null) {
        const fill = method1(frame.link.tree, part, "fill", given);
        frame.statement(new Evaluate(fill, true));
    } else if (
        is<BindingRef>(root) &&
        rowCount(work.destination.path) === 0 &&
        frame.kept(root) &&
        reading.body.binding(root).mode.owned()
    ) {
        const home = frame.home(root);
        const fill = method1(frame.link.tree, home, "fill", given);
        frame.statement(new Evaluate(fill, true));
    } else {
        endEmpty(frame, work, installation);
        if (installation.empty) {
            const fill = runtimeCall2(frame.link, runtimeFillplace, target, given);
            frame.statement(new Evaluate(fill, true));
        } else {
            assignPlace(frame, target, given);
        }
    }
    complete(reading, frame, work.at);
}

export function assignPlace(frame: mut<Frame>, place: ExpressionId, value: ExpressionId): void {
    const path = frame.packed(place);
    if (path === null) {
        frame.statement(new Assign(place, value));
        return;
    }
    const whole = path.whole;
    if (whole !== null) {
        const wrapper = typeValue(frame.link.tree, whole);
        const packed = invoke1(frame.link.tree, wrapper, value);
        frame.statement(new Assign(path.root, packed));
    } else {
        const put = updatePart(frame.link, path, path.logical, value);
        frame.statement(new Evaluate(put, true));
    }
}

export function immediateInstall(reading: Reading, entry: Entry, alone: boolean): boolean {
    const start = entry.start;
    if (!is<StepRef>(start) || rowCount(entry.sample) !== 0 || rowCount(entry.changes) !== 0) {
        return false;
    }
    const step = rowAt(rowAt(reading.cleanup.generals, start.plan.position).steps, start.position);
    if (is<Guarded>(step) || rowCount(step.before) !== 0 || step.failure !== null) {
        return false;
    }
    if (alone && (step.success !== null || is<EntryKey>(entry.success))) {
        return false;
    }
    const work: borrow<Work> = step.work;
    return is<Install>(work) && work.entry.position === entry.key.position;
}
