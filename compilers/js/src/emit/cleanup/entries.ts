import { Id } from "@base/identity/id";
import { TruthLiteral } from "../../tree/literal.js";
import { Assign } from "../../tree/expression.js";
import { signalCompleted as completed, signalFailed as failed } from "@program/targets/control/bodies";
import { account, nativeStep, explicitWork, member } from "./groups.js";
import { operatorEqual } from "../../tree/operator.js";
import type { Point } from "@core/bodies/structure";
import {
    retainedHandlers,
    bypassesCatch,
    contexts,
    dispatch,
    finalizerEntry,
    eventAt,
    silentTransfer,
} from "../frame/events.js";
import { PairIndex } from "@base/identity/pair-index";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { appendRow, popRow, rowAt, rowCount } from "@platform/list";
import {
    type SelectedBody,
    type Signal,
    type Disposition,
    nativeSignal,
    writtenSignal,
} from "@program/targets/control/bodies";
import {
    type Arrive,
    type Cleanup,
    type Entry,
    Ordered,
    OrderedStart,
    StepRef,
    EndRange,
    type Work,
    Guarded,
    Install,
} from "@program/targets/control/cleanup";
import {
    type Arrival,
    Raise as Raised,
    Departure,
    Event,
    EntryKey,
    type Outcome,
    Path,
    type Outcomes,
} from "@program/targets/control/events";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Caught, If, Protect, Raise, Finalized } from "../../tree/statement.js";
import { retained } from "../frame/bindings.js";
import { binary, integer, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { applyChanges, capture, nativeEnd, sampled, writeEnd } from "./ends.js";
import { writeOrdered } from "./ordered.js";
import { installOnBoth } from "./general.js";

export function projectCleanup(body: SelectedBody): Cleanup {
    const keep = retained();
    return body.cleanup(keep);
}

export function onExit(frame: mut<Frame>, source: Source, outcome: Outcome | null): void {
    if (is<Path>(outcome)) {
        enterCleanup(frame, source, outcome.transfer, null);
    }
}

// The old error survives if the residual work completes normally.
export function protectedWork(
    frame: mut<Frame>,
    source: Source,
    body: Block,
    failure: Departure | Event,
    install: Block | null,
): void {
    const direct = is<Departure>(failure)
        ? silentTransfer(source, failure, frame)
        : !explicitWork(frame, source, failure, failed);
    if (direct) {
        if (is<Event>(failure)) {
            nativeStep(frame, source, failure, failed);
        }
        for (let i: uint32 = 0; i < body.count; i += 1) {
            const item = frame.link.tree.identity(body, i);
            frame.include(item);
        }
        return;
    }
    const error = frame.link.tree.bindings.add(new Binding("error"));
    frame.enter();
    if (is<Departure>(failure)) {
        enterCleanup(frame, source, failure, install);
    } else {
        writeSignal(frame, source, failure, failed, null);
    }
    const thrown = reference(frame.link.tree, error);
    frame.statement(new Raise(thrown));
    const items = frame.leave();
    const handler = frame.link.tree.block(items);
    frame.statement(new Protect(body, new Caught(error, handler, null)));
}

function ordered(frame: mut<Frame>, source: Source, entry: Entry, start: OrderedStart): void {
    const scope = entry.scope;
    if (scope === null) {
        throw new Error("Ordered end without region");
    }
    const region = rowAt(source.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        throw new Error("Ordered end outside its selected scope");
    }
    const bound = frame.limits.at(scope.position);
    const limit = bound === 0xffff_ffff ? rowCount(region.form.ends) : bound;
    if (start.index === limit) {
        return;
    }
    const failure: borrow<Departure | null> = entry.onFailure;
    if (failure === null) {
        writeOrdered(frame, source, region.form, start, limit);
        return;
    }
    frame.enter();
    writeOrdered(frame, source, region.form, start, limit);
    const items = frame.leave();
    const body = frame.link.tree.block(items);
    protectedWork(frame, source, body, failure, null);
}

export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: Block | null,
): void {
    let key: EntryKey | Arrive = source.cleanup.first(is<Departure>(start) ? start.entry : start);
    while (is<EntryKey>(key)) {
        const entry = rowAt(source.cleanup.entries, key.position);
        appendRow(frame.samples, new PairIndex());
        for (let i: uint32 = 0; i < rowCount(entry.sample); i += 1) {
            capture(frame, rowAt(entry.sample, i));
        }
        applyChanges(frame, entry.changes);
        const at = entry.start;
        if (is<OrderedStart>(at)) {
            ordered(frame, source, entry, at);
        } else if (is<StepRef>(at)) {
            writeGeneral(frame, source, entry, at, installation);
        }
        popRow(frame.samples);
        key = entry.success;
    }
    if (is<Departure>(start)) {
        if (bypassesCatch(frame, start)) {
            bypass(frame, start.arrival);
        }
        selectArrival(frame, source, start.arrival);
    }
}

function selectArrival(frame: mut<Frame>, source: Source, arrival: Arrival): void {
    const to = dispatch(frame, arrival);
    if (to !== null) {
        const selector = frame.selector(to.body);
        const context = integer(frame.link.tree, to.context);
        frame.setSlot(selector, context, true);
    }
}

export function resumeWaiting(frame: mut<Frame>, source: Source): void {
    const active = frame.active;
    if (active === null) {
        throw new Error("A waiting transfer needs its finalizer");
    }
    const entry = finalizerEntry(source.body, active);
    for (let i: uint32 = 0; i < contexts(entry); i += 1) {
        const row = entry.at(i);
        if (rowCount(row.context.waiting) === 0) {
            continue;
        }
        const waiting = rowAt(row.context.waiting, 0);
        if (rowCount(waiting.resume) === 0) {
            continue;
        }
        const arrival = rowAt(waiting.resume, 0);
        const skips = is<Raised>(waiting.pending.reason) && retainedHandlers(frame, arrival) < frame.handlers.count();
        if (!skips && dispatch(frame, arrival) === null) {
            continue;
        }
        frame.enter();
        if (skips) {
            bypass(frame, arrival);
        }
        selectArrival(frame, source, arrival);
        const items = frame.leave();
        if (contexts(entry) === 1) {
            for (let j: uint32 = 0; j < items.count(); j += 1) {
                frame.include(items.at(j));
            }
            return;
        }
        const selector = frame.selector(active);
        const tag = reference(frame.link.tree, selector);
        const index = integer(frame.link.tree, waiting.entry);
        const matches = binary(frame.link.tree, operatorEqual, tag, index);
        const body = frame.link.tree.block(items);
        frame.statement(new If(matches, body, null));
    }
}

export function complete(frame: mut<Frame>, source: Source, point: Point): void {
    const event = eventAt(source.body, point);
    writeSignal(frame, source, event, completed, null);
}

export function quiet(frame: Frame, source: Source, point: Point): boolean {
    const event = eventAt(source.body, point);
    return !explicitWork(frame, source, event, completed);
}

// A return can retire an outer owner while its text is still inside a source try.
function bypass(frame: mut<Frame>, arrival: Arrival): void {
    const depth = retainedHandlers(frame, arrival);
    for (let i = frame.handlers.count(); i > depth; i -= 1) {
        const handler = frame.handlers.at(i - 1);
        let flag = frame.bypasses.lookup(handler, 0);
        if (flag === null) {
            const binding = frame.link.tree.bindings.add(new Binding("leaving"));
            flag = binding.position;
            frame.bypasses.insert(handler, 0, binding.position);
        }
        const target = reference(frame.link.tree, new Id<Binding>(flag));
        const yes = frame.link.tree.addExpression(new TruthLiteral(true));
        const set = frame.link.tree.addExpression(new Assign(target, yes));
        frame.effect(set);
    }
}

function arm(frame: mut<Frame>, source: Source, entry: Entry, step: StepRef | null, install: Block | null): Block {
    frame.enter();
    if (step !== null) {
        writeGeneral(frame, source, entry, step, install);
    }
    const items = frame.leave();
    return frame.link.tree.block(items);
}

export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    entry: Entry,
    start: StepRef,
    installation: Block | null,
): void {
    let next: StepRef | null = start;
    while (next !== null) {
        if (next.plan.owner.serial !== source.cleanup.owner.serial) {
            throw new Error("Foreign cleanup plan");
        }
        const plan = rowAt(source.cleanup.generals, next.plan.position);
        const step = rowAt(plan.steps, next.position);
        if (is<Guarded>(step)) {
            const test = sampled(frame, step.sample);
            const yes = arm(frame, source, entry, step.yes, installation);
            const no = step.no === null ? null : arm(frame, source, entry, step.no, installation);
            frame.statement(new If(test, yes, no));
            return;
        }
        applyChanges(frame, step.before);
        const work: borrow<Work> = step.work;
        const failure: borrow<Departure | null> = step.failure;
        if (is<Install | EndRange>(work)) {
            if (installation === null) {
                throw new Error("Missing prepared replacement");
            }
            if (is<Install>(work) && work.entry.owner.serial !== entry.key.owner.serial) {
                throw new Error("Foreign installation");
            }
            if (is<EndRange>(work) && failure !== null) {
                protectedWork(frame, source, installation, failure, null);
                next = step.success;
                continue;
            }
            for (let i: uint32 = 0; i < installation.count; i += 1) {
                const item = frame.link.tree.identity(installation, i);
                frame.include(item);
            }
        } else if (!nativeEnd(source, work)) {
            next = step.success;
            continue;
        } else if (failure === null) {
            writeEnd(frame, source, work, step.site);
        } else {
            frame.enter();
            writeEnd(frame, source, work, step.site);
            const items = frame.leave();
            const block = frame.link.tree.block(items);
            if (installation !== null && installOnBoth(frame, source, step, failure, entry.key)) {
                frame.statement(new Protect(block, new Finalized(installation)));
                return;
            }
            protectedWork(frame, source, block, failure, installation);
        }
        next = step.success;
    }
}

function perform(
    frame: mut<Frame>,
    source: Source,
    row: Outcomes,
    kind: Signal,
    installation: Block | null,
): Disposition {
    if (!kind.replacing()) {
        const outcome: borrow<Outcome | null> = kind.outcome(row);
        const explicit = is<Path>(outcome) && !silentTransfer(source, outcome.transfer, frame);
        onExit(frame, source, outcome);
        return explicit ? writtenSignal : nativeSignal;
    }
    const key = row.replacement;
    if (key !== null && is<EntryKey>(source.cleanup.first(key))) {
        enterCleanup(frame, source, key, installation);
    } else if (installation !== null) {
        for (let i: uint32 = 0; i < installation.count; i += 1) {
            const item = frame.link.tree.identity(installation, i);
            frame.include(item);
        }
    }
    return writtenSignal;
}

export function writeSignal(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    kind: Signal,
    installation: Block | null,
): void {
    if (!event.reachable) {
        return;
    }
    if (contexts(event) === 1) {
        const how = perform(frame, source, event.at(0), kind, installation);
        account(frame, event, 0, kind, how);
        return;
    }
    if (frame.active === null) {
        const root = finalizerEntry(source.body, source.body.root);
        const index = event.index(root.at(0).context);
        const how = perform(frame, source, event.at(index), kind, installation);
        account(frame, event, index, kind, how);
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    if (rowCount(groups) === 1) {
        const group = rowAt(groups, 0);
        const how = perform(frame, source, event.at(group.representative), kind, installation);
        account(frame, event, group, kind, how);
        return;
    }
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        frame.enter();
        const how = perform(frame, source, event.at(group.representative), kind, installation);
        account(frame, event, group, kind, how);
        const items = frame.leave();
        if (items.count() !== 0) {
            const condition = member(frame, event, group);
            const body = frame.link.tree.block(items);
            frame.statement(new If(condition, body, null));
        }
    }
}
