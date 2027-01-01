import { LiveHome } from "../../tree/choices.js";
import { Temporary } from "../../tree/binding.js";
import { primaryWord } from "../frame/bindings.js";
import { liveRole } from "@program/targets/selection/suggestions";
import { Binding } from "../../tree/binding.js";
import { passes, continues } from "./route.js";
import { writtenSignal } from "@program/targets/control/bodies";
import { smallLiteral } from "../../tree/literal.js";
import { samePoint } from "@core/bodies/structure";
import { nativeSignal } from "@program/targets/control/bodies";
import { impossibleSignal } from "@program/targets/control/bodies";
import { Type } from "../../tree/type.js";
import { Suspension } from "@program/targets/control/events";
import type { Signal } from "@program/targets/control/bodies";
import { RangeCall } from "./input.js";
import { PendingPart } from "../../tree/expression.js";
import { MatchArm } from "../../tree/statement.js";
import { Match } from "../../tree/statement.js";
import { Impossible } from "@program/targets/control/events";
import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import type { Expression } from "../../tree/expression.js";
import { Excluded } from "../../tree/expression.js";
import type { Event } from "@program/targets/control/events";
import { Evaluate as EvaluateValue } from "../../tree/statement.js";
import { BindingRef, Point } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { mut, uint32, borrow } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { AsyncSequence, ConstructorBody, SequenceBody, Task, signalCompleted } from "@program/targets/control/bodies";
import {
    Ordered,
    OrderedStart,
    StepRef,
    Action,
    Install,
    Arrive,
    EndValue,
    Guarded,
} from "@program/targets/control/cleanup";
import type { InstallValue, Work, Entry } from "@program/targets/control/cleanup";
import { EntryKey, EntryKey as NextEntry, Finish, Path, Raise, ReturnResult } from "@program/targets/control/events";
import type { Departure, Outcome } from "@program/targets/control/events";
import { applyChanges, endHeld, endsInParts, writeEnd } from "./ends.js";
import { displaced, endsPart, installs, exchange } from "./general.js";
import { Prepared, sampled } from "./input.js";
import type { CleanupInput } from "./input.js";
import { finishInterval, directFinish } from "./route.js";
import { discard, bindValue, location, sameHome } from "../expressions/places.js";
import { assembleReceiver, markReceiver } from "../expressions/receiver.js";
import { separate } from "../expressions/separate.js";
import { eventAt, outcomesAt, returningReceiver, written } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import type { Block } from "../../tree/block.js";
import {
    Hold,
    Branch,
    Store,
    End as EndCall,
    ReportEnd,
    SaveEnd,
    Endings,
    PassEnd,
    Remember,
} from "../../tree/statement.js";
import type { EndFailure } from "../../tree/statement.js";

export function enterCleanup(frame: mut<Frame>, page: Source, departure: Departure, input: CleanupInput): void {
    entryBlock(frame, page, departure.entry, input);
}

export function entryBlock(frame: mut<Frame>, page: Source, key: EntryKey, input: CleanupInput): void {
    const effective = page.cleanup.first(key);
    if (!is<NextEntry>(effective)) {
        return;
    }
    const entry = rowAt(page.cleanup.entries, effective.position);
    if (entry.key.owner.serial !== key.owner.serial) {
        throw new Error("Rust end in the wrong activation");
    }
    const level = frame.sample.count();
    for (let i: uint32 = 0; i < rowCount(entry.sample); i += 1) {
        const guard = rowAt(entry.sample, i);
        const home = frame.flag(guard);
        const saved = frame.tree.bindings.add(
            new Binding(null, new Temporary(new LiveHome(), primaryWord(liveRole.names(null))), false, null),
        );
        const value = frame.tree.read(home);
        frame.statement(new Hold(saved, value));
        frame.sample.insert(home.position, level, saved.position);
    }
    applyChanges(frame, entry.changes);
    const start = entry.start;
    if (is<OrderedStart>(start)) {
        const scope = entry.scope;
        if (scope === null) {
            throw new Error("Missing ordered Rust end region");
        }
        const region = rowAt(page.cleanup.regions, scope.position);
        if (region === null || !is<Ordered>(region.form)) {
            throw new Error("Missing ordered Rust end");
        }
        writeOrdered(frame, page, entry, region.form, input);
    } else if (is<StepRef>(start)) {
        writeStep(frame, page, start, input, null);
    }

    while (frame.sample.count() > level) {
        frame.sample.pop();
    }
    const next = entry.success;
    if (is<NextEntry>(next)) {
        entryBlock(frame, page, next, input);
    }
}

export function depart(
    frame: mut<Frame>,
    page: Source,
    exit: Departure,
    result: ExpressionId | null,
    input: CleanupInput,
): void {
    const payload = exit.pending.payload;
    let saved = result;
    const form = page.body.form;
    if (saved === null && is<ConstructorBody>(form) && is<ReturnResult>(exit.pending.reason)) {
        const receiver = frame.name(form.receiver);
        saved = frame.tree.receiverUse(receiver, true, false);
    }
    const direct = directFinish(page, exit);
    if (
        !direct &&
        payload !== null &&
        saved !== null &&
        !is<Raise>(exit.pending.reason) &&
        !returningReceiver(page.body, exit.pending)
    ) {
        bindValue(frame, page, payload, saved, false);
        saved = null;
    } else if (!direct && payload === null && saved !== null && !is<ConstructorBody>(form)) {
        // A result without a value has no home. Its call still runs before the ends and the finalizers.
        discard(frame, saved);
        saved = null;
    }
    if (!direct) {
        enterCleanup(frame, page, exit, input);
    }
    finishInterval(frame, page, exit, saved);
}

export function proceed(frame: mut<Frame>, page: Source, at: Point): void {
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return;
    }
    separate(frame, page, event, null);
    const answers = outcomesAt(page.body, event, frame.context);
    if (answers.completesReceiver) {
        assembleReceiver(frame, page, answers.conditionalReceiver);
    }
    if (frame.insideFinalizer && rowCount(page.cleanup.nativeGroups(event)) > 1) {
        if (continues(frame, page, event)) {
            passes(frame, page, event);
            return;
        }
        if (splitSignal(frame, page, event, signalCompleted, null)) {
            return;
        }
    }
    const outcome: borrow<Outcome | null> = answers.completed;
    written(frame, page, event, signalCompleted, outcome);
    if (is<Path>(outcome)) {
        depart(frame, page, outcome.transfer, null, null);
    }
}

export function install(frame: mut<Frame>, page: Source, work: InstallValue, prepared: Prepared | null): void {
    if (prepared !== null && prepared.installed) {
        proceed(frame, page, work.at);
        return;
    }
    const destination = prepared === null ? location(frame, page, work.destination) : prepared.place;
    const source = work.source;
    const value =
        prepared !== null
            ? prepared.value
            : source === null
              ? null
              : is<BindingRef>(source)
                ? frame.local(source)
                : constant(frame.tree, new Forms(page.program, page.layout), source);
    if (value === null) {
        throw new Error("Missing Rust installation source");
    }
    if (!sameHome(frame, destination, value)) {
        let store = new Store(destination, value);
        const written = prepared === null ? null : prepared.written;
        store.authored = written === null ? null : frame.name(written);
        frame.statement(store);
    }
    proceed(frame, page, work.at);
}

export function writeStep(
    frame: mut<Frame>,
    page: Source,
    at: StepRef,
    input: CleanupInput,
    stop: StepRef | null,
): void {
    if (stop !== null && stop.position === at.position && stop.plan.position === at.plan.position) {
        return;
    }
    const graph = rowAt(page.cleanup.generals, at.plan.position);
    const step = rowAt(graph.steps, at.position);
    if (is<Guarded>(step)) {
        const join = step.join;
        const boundary = join === null ? stop : join;
        const test = sampled(frame, step.sample);
        const chosen = step.yes;
        const other = step.no;
        frame.begin();
        if (chosen !== null) {
            writeStep(frame, page, chosen, input, boundary);
        }
        const yes = frame.end();
        frame.begin();
        if (other !== null) {
            writeStep(frame, page, other, input, boundary);
        }
        const no = frame.end();
        const form = page.body.form;
        if (
            !frame.assembled &&
            is<ConstructorBody>(form) &&
            ((no.count === 0 && endsPart(page, form.receiver, chosen, boundary)) ||
                (yes.count === 0 && endsPart(page, form.receiver, other, boundary)))
        ) {
            markReceiver(frame, page, form.receiver);
        }
        frame.statement(new Branch(test, yes, no));
        if (join !== null) {
            writeStep(frame, page, join, input, stop);
        }
        return;
    }
    applyChanges(frame, step.before);
    const work: borrow<Work> = step.work;
    if (is<Install>(work)) {
        const owner = rowAt(page.cleanup.entries, work.entry.position);
        const value: borrow<InstallValue | null> = owner.install;
        if (owner.key.owner.serial !== work.entry.owner.serial || value === null) {
            throw new Error("Missing selected replacement");
        }
        install(frame, page, value, is<Prepared>(input) ? input : null);
    } else {
        const failed: borrow<Departure | null> = step.failure;
        const after = step.success;
        const inside =
            after === null ||
            stop === null ||
            stop.position !== after.position ||
            stop.plan.position !== after.plan.position;
        if (inside && failed !== null && commonInstall(frame, page, step, input, stop)) {
            return;
        }
        let rest = input;
        let old: ExpressionId | null = null;
        if (
            is<EndValue>(work) &&
            is<Prepared>(input) &&
            displaced(frame, page, work, input) &&
            installs(page, after, stop)
        ) {
            old = exchange(frame, input);
            let done = input;
            done.installed = true;
            rest = done;
        }
        let residual: Block | null = null;
        if (failed !== null) {
            frame.begin();
            depart(frame, page, failed, null, rest);
            residual = frame.end();
        }
        if (old !== null && is<EndValue>(work)) {
            endHeld(frame, page, work, residual, old);
        } else {
            writeEnd(frame, page, work, residual, rest);
        }
        if (after !== null) {
            writeStep(frame, page, after, rest, stop);
        }
        return;
    }
    const next = step.success;
    if (next !== null) {
        writeStep(frame, page, next, input, stop);
    }
}

// The selected end has an Install successor on both paths. Only the
// installation itself is common. Preserve the rest of each continuation.
function commonInstall(
    frame: mut<Frame>,
    page: Source,
    step: Action,
    input: CleanupInput,
    stop: StepRef | null,
): boolean {
    const next = step.success;
    const failed: borrow<Departure | null> = step.failure;
    const removed: borrow<Work> = step.work;
    if (is<EndValue>(removed) && endsInParts(frame, page, removed)) {
        return false;
    }
    if (next === null || failed === null || !is<Raise>(failed.pending.reason)) {
        return false;
    }
    const effective = page.cleanup.first(failed.entry);
    if (is<Arrive>(effective)) {
        return false;
    }
    const entry = rowAt(page.cleanup.entries, effective.position);
    const start = entry.start;
    if (!is<StepRef>(start) || rowCount(entry.sample) !== 0 || rowCount(entry.changes) !== 0) {
        return false;
    }
    const left = rowAt(rowAt(page.cleanup.generals, next.plan.position).steps, next.position);
    const right = rowAt(rowAt(page.cleanup.generals, start.plan.position).steps, start.position);
    if (
        is<Guarded>(left) ||
        is<Guarded>(right) ||
        rowCount(left.before) !== 0 ||
        rowCount(right.before) !== 0 ||
        left.failure !== null ||
        right.failure !== null ||
        right.success !== null
    ) {
        return false;
    }
    const a: borrow<Work> = left.work;
    const b: borrow<Work> = right.work;
    const end: borrow<Work> = step.work;
    if (
        !is<Install>(a) ||
        !is<Install>(b) ||
        is<Install>(end) ||
        a.entry.position !== b.entry.position ||
        a.entry.owner.serial !== b.entry.owner.serial
    ) {
        return false;
    }
    const owner = rowAt(page.cleanup.entries, a.entry.position);
    const value: borrow<InstallValue | null> = owner.install;
    if (value === null) {
        throw new Error("Missing common installation");
    }
    const saved = frame.fresh();
    if (is<Prepared>(input) && is<EndValue>(end) && displaced(frame, page, end, input)) {
        const old = exchange(frame, input);
        const executor = page.layout.releaseExecutor(end.type) !== null;
        frame.statement(new EndCall(old, new SaveEnd(saved), executor));
        proceed(frame, page, value.at);
    } else {
        writeEnd(frame, page, end, new SaveEnd(saved), input);
        install(frame, page, value, is<Prepared>(input) ? input : null);
    }
    const following = entry.success;
    const direct =
        is<Finish>(failed.arrival) &&
        rowCount(failed.continuation) === 0 &&
        !is<Task | AsyncSequence | SequenceBody>(page.body.form) &&
        is<Arrive>(following);
    let residual: Block | null = null;
    if (!direct) {
        frame.begin();
        if (is<EntryKey>(following)) {
            entryBlock(frame, page, following, input);
        }
        finishInterval(frame, page, failed, null);
        residual = frame.end();
    }
    frame.statement(new ReportEnd(saved, residual));
    const success = left.success;
    if (success !== null) {
        writeStep(frame, page, success, input, stop);
    }
    return true;
}

export function writeOrdered(frame: mut<Frame>, page: Source, entry: Entry, order: Ordered, input: CleanupInput): void {
    const failure: borrow<Departure | null> = entry.onFailure;
    const start = entry.start;
    if (!is<OrderedStart>(start)) {
        throw new Error("Expected ordered Rust end");
    }
    frame.begin();
    const empty = frame.end();
    const combined = failure !== null && start.index + 1 < rowCount(order.ends);
    let failed: EndFailure = null;
    let finalFailure = empty;
    if (
        !combined &&
        failure !== null &&
        is<Raise>(failure.pending.reason) &&
        !is<Task | AsyncSequence | SequenceBody>(page.body.form) &&
        directFinish(page, failure)
    ) {
        failed = new PassEnd();
    } else if (failure !== null) {
        frame.begin();
        depart(frame, page, failure, null, input);
        finalFailure = frame.end();
        failed = finalFailure;
    }
    if (combined) {
        frame.begin();
    }
    for (let i: uint32 = start.index; i < rowCount(order.ends); i += 1) {
        const action = rowAt(order.ends, i);
        const guard = action.condition;
        const test = guard === null ? null : sampled(frame, guard);
        if (test !== null) {
            frame.begin();
        }
        applyChanges(frame, action.before);
        const residual: EndFailure = action.fails ? (combined ? new Remember() : failed) : null;
        writeEnd(frame, page, action.work, residual, input);
        if (test !== null) {
            const yes = frame.end();
            frame.statement(new Branch(test, yes, empty));
        }
    }
    if (combined) {
        const ends = frame.end();
        frame.statement(new Endings(ends, finalFailure));
    }
}

export function splitSignal(
    frame: mut<Frame>,
    page: Source,
    event: Event,
    signal: Signal,
    input: CleanupInput | Suspension | ExpressionId,
): boolean {
    const active = frame.context;
    if (active === null || !frame.insideFinalizer) {
        return false;
    }
    const groups = page.cleanup.nativeGroups(event);
    if (rowCount(groups) < 2) {
        return false;
    }
    frame.usesPending = true;
    let returned: ExpressionId | null = null;
    if (is<Id<Expression>>(input)) {
        const name = frame.fresh();
        frame.statement(new Hold(name, input));
        returned = frame.tree.read(name);
    }
    let arms = new IdList<MatchArm>();
    const limit = rowCount(frame.routes);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        let keys = new IdList<Expression>();
        let entered: uint32 | null = null;
        for (let j: uint32 = 0; j < rowCount(group.indices); j += 1) {
            const row = event.at(rowAt(group.indices, j));
            const entry = rowAt(row.context.waiting, 0).entry;
            for (let k: uint32 = 0; k < limit; k += 1) {
                const route = rowAt(frame.routes, k);
                if (route.entry.body.position === active.body.position && route.entry.context === entry) {
                    const number = route.resume.number;
                    const key = smallLiteral(new Type("u32", null, null, null), number);
                    keys.append(frame.expression(key));
                    if (entered === null || rowAt(group.indices, j) === group.representative) {
                        entered = k;
                    }
                }
            }
        }
        if (entered === null) {
            continue;
        }
        const selected = event.at(group.representative);
        frame.context = rowAt(frame.routes, entered).entry;
        frame.begin();
        if (signal.replacing()) {
            const replacement = selected.replacement;
            if (replacement === null || is<Suspension | Id<Expression>>(input)) {
                throw new Error("Missing waiting replacement");
            }
            if (is<RangeCall>(input) && is<Arrive>(page.cleanup.first(replacement))) {
                frame.statement(new EvaluateValue(input.value));
                frame.emission.handle(event, group, signal, nativeSignal);
            } else {
                entryBlock(frame, page, replacement, input);
                frame.emission.handle(event, group, signal, writtenSignal);
            }
        } else {
            const outcome: borrow<Outcome | null> = signal.outcome(selected);
            if (outcome === null) {
                throw new Error("Missing waiting outcome");
            }
            if (is<Path>(outcome)) {
                if (is<Suspension>(input)) {
                    const index = samePoint(event.point, input.point)
                        ? group.representative
                        : eventAt(page.body, input.point).index(selected.context);
                    let found = false;
                    for (let j: uint32 = 0; j < rowCount(input.cases); j += 1) {
                        const resume = rowAt(input.cases, j);
                        if (resume.context === index) {
                            const offered = frame.offered;
                            // Each way offers the value under a binding of its own.
                            frame.offered = offered === null ? null : resume.offer;
                            depart(frame, page, outcome.transfer, null, resume.outstanding);
                            frame.offered = offered;
                            found = true;
                            break;
                        }
                    }
                    if (!found) {
                        throw new Error("Missing waiting resumption");
                    }
                } else if (is<Id<Expression>>(input)) {
                    depart(frame, page, outcome.transfer, returned, null);
                } else {
                    depart(frame, page, outcome.transfer, null, input);
                }
            } else if (is<Impossible>(outcome)) {
                const excluded = frame.expression(new Excluded());
                frame.statement(new EvaluateValue(excluded));
            }
            frame.emission.handle(
                event,
                group,
                signal,
                is<Impossible>(outcome) ? impossibleSignal : is<Path>(outcome) ? writtenSignal : nativeSignal,
            );
        }
        const body = frame.end();
        frame.context = active;
        const patterns = frame.tree.expressions.run(keys);
        arms.append(frame.tree.arms.add(new MatchArm(patterns, body)));
    }
    frame.begin();
    const impossible = frame.expression(new Excluded());
    frame.statement(new EvaluateValue(impossible));
    const miss = frame.end();
    const tag = frame.expression(new PendingPart(active.body.position, null));
    const choices = frame.tree.arms.run(arms);
    frame.statement(new Match(tag, choices, miss));
    return true;
}
