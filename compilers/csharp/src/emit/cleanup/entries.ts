import { liveRole, previousRole } from "@program/targets/selection/suggestions";
import {
    type SelectedBody,
    signalCompleted,
    signalFailed,
    signalReplacement,
    writtenSignal,
} from "@program/targets/control/bodies";
import { type Homes, retained } from "../frame/bindings.js";
import {
    type Cleanup,
    sameResidual,
    NativeGroup,
    Arrive,
    OrderedStart,
    Ordered,
    StepRef,
    type Region,
    Guarded,
    type Action,
    type Work,
    EndRange,
    Install,
    type InstallValue,
    type Entry,
} from "@program/targets/control/cleanup";
import { type Frame, mark } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Departure, type EntryKey, Outcomes, Path, type Outcome, type Event } from "@program/targets/control/events";
import { ContentCall } from "./general.js";
import { rowAt, rowCount, type List } from "@platform/list";
import { replace } from "lang:storage";
import { flag, applyChanges, writeEnd } from "./ends.js";
import { Type } from "../../tree/type.js";
import { type Statement, Declare, If, Evaluate, Assign, Raise, Try } from "../../tree/statement.js";
import { type Expression, Child, Negated, Syntax, Reference } from "../../tree/expression.js";
import { type Point, BindingRef, samePoint } from "@core/bodies/structure";
import { eventAt, handled, emitGroup } from "../frame/events.js";
import { location } from "../expressions/places.js";
import { constantOperand } from "../values/constant.js";
import { protectedStep, selectNative, suffix } from "./ordered.js";

export function projectCleanup(body: SelectedBody, homes: Homes): Cleanup {
    return body.cleanup(retained(homes), null);
}

export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: uint32 | ContentCall | null,
): void {
    if (is<Departure>(start)) {
        selectNative(frame, start, true);
    }
    const first = source.cleanup.first(is<Departure>(start) ? start.entry : start);
    if (is<Arrive>(first)) {
        return;
    }
    let current: EntryKey = first;
    while (true) {
        if (current.owner.serial !== source.cleanup.owner.serial) {
            throw new Error("Foreign cleanup entry");
        }
        const entry = rowAt(source.cleanup.entries, current.position);
        let previous = replace(frame.samples, new Map<string, uint32>());
        for (let i: uint32 = 0; i < rowCount(entry.sample); i += 1) {
            const guard = rowAt(entry.sample, i);
            const value = flag(frame, guard, false);
            const saved = frame.temporary(new Type("bool"), previousRole.names(liveRole.names(null)));
            frame.emit(new Declare(saved, value, false));
            frame.samples.set(`${guard.scope.position}.${guard.position}`, saved);
        }
        applyChanges(frame, source, entry.changes);
        const work = entry.start;
        const scope = entry.scope;
        if (is<OrderedStart>(work)) {
            if (scope === null) {
                throw new Error("Ordered cleanup without a scope");
            }
            const region = rowAt(source.cleanup.regions, scope.position);
            if (region === null || !is<Ordered>(region.form)) {
                throw new Error("Missing ordered scope");
            }
            const limit = frame.protectedScopes.get(scope.position) ?? rowCount(region.form.ends);
            if (work.index < limit) {
                writeOrdered(frame, source, entry, region.form, limit);
            }
        } else if (is<StepRef>(work) && !protectedStep(frame, source, scope, work)) {
            writeGeneral(frame, source, work, installation, null);
        }
        frame.samples = move(previous);
        const next = entry.success;
        if (is<Arrive>(next)) {
            return;
        }
        current = next;
    }
}

export function reserveGuards(frame: mut<Frame>, source: Source): void {
    for (let i: uint32 = 0; i < rowCount(source.cleanup.regions); i += 1) {
        const region = rowAt(source.cleanup.regions, i);
        if (region === null) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.initial); j += 1) {
            const guard = rowAt(region.initial, j).guard;
            const home = frame.temporary(new Type("bool"), liveRole.names(null));
            frame.guards.set(`${guard.scope.position}.${guard.position}`, home);
        }
    }
}

export function declareGuards(frame: mut<Frame>, region: Region): void {
    for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
        const item = rowAt(region.initial, i);
        const guard = item.guard;
        // A C# finally checks definite assignment from before the try.
        const initial = frame.add(new Syntax([item.value ? "true" : "false"], []));
        const home: uint32 = frame.guards[`${guard.scope.position}.${guard.position}`];
        frame.emit(new Declare(home, initial, false));
    }
}

// A native catch may have no error binding at all. Shared conditional
// storage alone does not establish a native declaration or a read.
function conditionalHomes(frame: Frame): Set<uint32> {
    let needed = new Set<uint32>();
    for (const item of frame.routine.statements) {
        if (is<Declare>(item) && frame.routine.variables[item.variable].conditional) {
            needed.insert(item.variable);
        }
    }
    for (const value of frame.routine.expressions) {
        if (is<Reference>(value) && !value.constant && frame.routine.variables[value.slot].conditional) {
            needed.insert(value.slot);
        }
    }
    return move(needed);
}

// Only guard declarations and pure writes created by applyChanges may
// disappear. Keep the statement ids of everything else, including sites.
function writeOnly(frame: Frame, unused: Set<uint32>, id: uint32): boolean {
    const item: borrow<Statement> = frame.routine.statements[id];
    if (is<Declare>(item)) {
        return unused.contains(item.variable);
    }
    if (!is<Assign>(item)) {
        return false;
    }
    const target: borrow<Expression> = frame.routine.expressions[item.target];
    return is<Reference>(target) && !target.constant && unused.contains(target.slot);
}

function usedGuards(frame: mut<Frame>): void {
    let unused = new Set<uint32>();
    for (const guard of frame.guards) {
        if (!frame.guardReads.contains(guard.value)) {
            unused.insert(guard.value);
        }
    }
    if (unused.len() === 0) {
        return;
    }
    for (let i: uint32 = 0; i < frame.routine.blocks.len(); i += 1) {
        const advance = frame.routine.blocks[i].advanceAt;
        let count: uint32 = 0;
        const size = frame.routine.blocks[i].nodes.len();
        for (let j: uint32 = 0; j < size; j += 1) {
            const id = frame.routine.blocks[i].nodes[j];
            if (advance !== null && advance === j) {
                frame.routine.blocks[i].advanceAt = count;
            }
            if (!writeOnly(frame, unused, id)) {
                frame.routine.blocks[i].nodes[count] = id;
                count += 1;
            }
        }
        if (advance !== null && advance === size) {
            frame.routine.blocks[i].advanceAt = count;
        }
        while (frame.routine.blocks[i].nodes.len() > count) {
            frame.routine.blocks[i].nodes.pop();
        }
    }
}

export function freshGuards(frame: mut<Frame>, source: Source): void {
    const homes = conditionalHomes(frame);
    const departs = frame.routine.blocks[0].departs;
    let code = replace(frame.routine.blocks[0].nodes, []);
    for (let slot: uint32 = 0; slot < frame.routine.variables.len(); slot += 1) {
        const local = frame.routine.variables[slot];
        if (local.conditional && (local.captured || !local.backing.isEmpty() || homes.contains(slot))) {
            frame.emit(new Declare(slot, null, false));
        }
    }
    for (let i: uint32 = 0; i < rowCount(source.cleanup.regions); i += 1) {
        const region = rowAt(source.cleanup.regions, i);
        if (region !== null && region.enter === null) {
            declareGuards(frame, region);
        }
    }
    frame.routine.blocks[0].departs = departs;
    for (const node of code) {
        frame.routine.blocks[0].nodes.push(node);
    }
    usedGuards(frame);
}

export function completedAt(source: Source, at: Point): boolean {
    const event = eventAt(source.body, at);
    if (!event.reachable) {
        return false;
    }
    const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    if (is<Outcomes>(rows)) {
        return is<Path>(rows.completed);
    }
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        if (is<Path>(rowAt(rows, i).completed)) {
            return true;
        }
    }
    return false;
}

export function completeAt(frame: mut<Frame>, source: Source, at: Point): void {
    const event = eventAt(source.body, at);
    if (!event.reachable) {
        return;
    }
    if (is<Outcomes>(event.outcomes)) {
        savedInstallation(frame, source, event, 0);
        const path: borrow<Outcome | null> = event.at(0).completed;
        handled(frame, event, 0, signalCompleted, path);
        if (is<Path>(path)) {
            enterCleanup(frame, source, path.transfer, null);
        }
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const result: borrow<Outcome | null> = event.at(group.representative).completed;
        handled(frame, event, group, signalCompleted, result);
        if (is<Path>(result) || event.at(group.representative).replacement !== null) {
            const block = frame.routine.child();
            frame.routine.enter(block);
            savedInstallation(frame, source, event, group);
            if (is<Path>(result)) {
                enterCleanup(frame, source, result.transfer, null);
            }
            frame.routine.leave();
            emitGroup(frame, event, group, rowCount(groups), block);
        }
    }
}

function savedInstallation(frame: mut<Frame>, source: Source, event: Event, row: uint32 | NativeGroup): void {
    const index = is<NativeGroup>(row) ? row.representative : row;
    const key = event.at(index).replacement;
    if (key === null) {
        return;
    }
    const target: borrow<InstallValue | null> = rowAt(source.cleanup.entries, key.position).install;
    if (target !== null && target.source !== null && samePoint(event.point, target.at)) {
        frame.emission.handle(event, row, signalReplacement, writtenSignal);
        enterCleanup(frame, source, key, null);
    }
}

export function failAt(frame: mut<Frame>, source: Source, event: Event): void {
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const failure: borrow<Outcome | null> = event.at(group.representative).failed;
        handled(frame, event, group, signalFailed, failure);
        if (is<Path>(failure)) {
            const block = frame.routine.child();
            frame.routine.enter(block);
            enterCleanup(frame, source, failure.transfer, null);
            frame.routine.leave();
            emitGroup(frame, event, group, rowCount(groups), block);
        }
    }
}

function sameStep(left: StepRef, right: StepRef | null): boolean {
    return right !== null && left.position === right.position && left.plan.position === right.plan.position;
}

// The steps from start up to stop. Both arms of a guard end at its join, so each step is written once.
export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    start: StepRef | null,
    installation: uint32 | ContentCall | null,
    stop: StepRef | null,
): void {
    let next = start;
    while (next !== null && !sameStep(next, stop)) {
        const step = rowAt(rowAt(source.cleanup.generals, next.plan.position).steps, next.position);
        if (!is<Guarded>(step)) {
            action(frame, source, step, installation);
            next = step.success;
            continue;
        }
        const join = step.join;
        const end = join === null ? stop : join;
        const yes = frame.routine.child();
        frame.routine.enter(yes);
        writeGeneral(frame, source, step.yes, installation, end);
        frame.routine.leave();
        const no = frame.routine.child();
        frame.routine.enter(no);
        writeGeneral(frame, source, step.no, installation, end);
        frame.routine.leave();
        const empty = frame.routine.blocks[no].nodes.len() === 0;
        const test = flag(frame, step.sample, true);
        if (frame.routine.blocks[yes].nodes.len() !== 0) {
            frame.emit(new If(test, yes, empty ? null : no));
        } else if (!empty) {
            const other = frame.add(new Negated(new Child(test)));
            frame.emit(new If(other, no, null));
        }
        next = join;
    }
}

function action(frame: mut<Frame>, source: Source, row: Action, installation: uint32 | ContentCall | null): void {
    const origin = frame.line;
    const failure: borrow<Departure | null> = row.failure;
    const block = frame.routine.child();
    frame.routine.enter(block);
    frame.line = mark(source, row.site);
    applyChanges(frame, source, row.before);
    const work: borrow<Work> = row.work;
    if (is<EndRange>(work) && is<ContentCall>(installation)) {
        const operation = installation.expression;
        frame.emit(new Evaluate(operation));
        frame.performed = operation;
    } else if (is<Install>(work)) {
        const entry = rowAt(source.cleanup.entries, work.entry.position);
        const target: borrow<InstallValue | null> = entry.install;
        if (target === null) {
            throw new Error("No value for a replacement installation");
        }
        const destination = location(frame, source, target.destination);
        const input = target.source;
        if (is<uint32>(installation)) {
            frame.emit(new Assign(destination, installation, "="));
        } else if (input === null) {
            throw new Error("Missing computed replacement at installation");
        } else if (is<BindingRef>(input)) {
            const index = frame.homes.local(input);
            const value = frame.add(new Reference(index));
            frame.emit(new Assign(destination, value, "="));
        } else {
            const operand = constantOperand(source.layout.shapes, input);
            if (operand === null) {
                throw new Error("No replacement constant");
            }
            const value = frame.add(move(operand));
            frame.emit(new Assign(destination, value, "="));
        }
        // A handoff already owns completion at the same point. A store
        // supplies its computed operand and has a distinct installation.
        if (installation !== null) {
            completeAt(frame, source, target.at);
        }
    } else {
        writeEnd(frame, source, work);
    }
    frame.routine.leave();
    if (failure !== null && frame.routine.blocks[block].nodes.len() !== 0) {
        const handler = frame.routine.child();
        frame.routine.enter(handler);
        enterCleanup(frame, source, failure, is<ContentCall>(installation) ? null : installation);
        if (frame.routine.blocks[handler].nodes.len() !== 0) {
            frame.emit(new Raise(null));
            frame.routine.leave();
            frame.emit(new Try(block, null, handler, null));
            frame.line = origin;
            return;
        }
        frame.routine.leave();
    }
    frame.routine.appendPrefix(block);
    frame.line = origin;
}

export function writeOrdered(frame: mut<Frame>, source: Source, entry: Entry, region: Ordered, limit: uint32): void {
    const start = entry.start;
    if (!is<OrderedStart>(start)) {
        throw new Error("Missing ordered cleanup index");
    }
    const failure: borrow<Departure | null> = entry.onFailure;
    if (failure === null) {
        suffix(frame, source, region, start.index, limit);
        return;
    }
    const handler = frame.routine.child();
    frame.routine.enter(handler);
    enterCleanup(frame, source, failure, null);
    if (frame.routine.blocks[handler].nodes.len() === 0) {
        frame.routine.leave();
        suffix(frame, source, region, start.index, limit);
        return;
    }
    frame.emit(new Raise(null));
    frame.routine.leave();
    const body = frame.routine.child();
    frame.routine.enter(body);
    suffix(frame, source, region, start.index, limit);
    frame.routine.leave();
    if (frame.routine.blocks[body].nodes.len() !== 0) {
        frame.emit(new Try(body, null, handler, null));
    }
}

// The body and handler have already consumed every selected operation.
// Only the native interval changes. A result local needs its declaration
// before the interval so the next statement can still use the result.
export function combineFailures(frame: mut<Frame>, source: Source): void {
    for (let i: uint32 = 0; i < frame.routine.blocks.len(); i += 1) {
        const size = frame.routine.blocks[i].nodes.len();
        if (size < 2) {
            continue;
        }
        const advance = frame.routine.blocks[i].advanceAt;
        let written: uint32 = 0;
        let prior: uint32 | null = null;
        for (let j: uint32 = 0; j < size; j += 1) {
            if (advance !== null && j === advance) {
                frame.routine.blocks[i].advanceAt = written;
                prior = null;
            }
            const id = frame.routine.blocks[i].nodes[j];
            const current: borrow<Statement> = frame.routine.statements[id];
            const start = prior;
            let target: uint32 | null = null;
            let child: uint32 | null = null;
            prior = null;
            if (!frame.routine.statementNotes.containsKey(id)) {
                if (
                    is<Try>(current) &&
                    current.residual !== null &&
                    current.closing === null &&
                    current.reader === null &&
                    current.delayed.isEmpty() &&
                    current.finalizer === null &&
                    frame.routine.blocks[current.body].nodes.len() === 1
                ) {
                    prior = written;
                    if (start !== null) {
                        const index = frame.routine.blocks[i].nodes[start];
                        const earlier: borrow<Statement> = frame.routine.statements[index];
                        if (
                            is<Try>(earlier) &&
                            earlier.residual !== null &&
                            sameResidual(source.cleanup, earlier.residual, current.residual)
                        ) {
                            target = earlier.body;
                            child = frame.routine.blocks[current.body].nodes[0];
                        }
                    }
                } else if (
                    start !== null &&
                    written === start + 1 &&
                    is<Declare>(current) &&
                    current.initial === null &&
                    !current.usingValue &&
                    !current.lendInitial &&
                    !current.materialized
                ) {
                    const local = frame.routine.variables[current.variable];
                    if (
                        local.mode.isEmpty() &&
                        local.backing.isEmpty() &&
                        !local.captured &&
                        !local.conditional &&
                        !local.type.storage() &&
                        !local.type.address &&
                        !local.type.view &&
                        !local.type.stackOnly
                    ) {
                        prior = start;
                    }
                }
            }
            if (target !== null && child !== null && start !== null) {
                frame.routine.blocks[target].nodes.push(child);
                if (written === start + 2) {
                    const region = frame.routine.blocks[i].nodes[start];
                    const declaration = frame.routine.blocks[i].nodes[start + 1];
                    frame.routine.blocks[i].nodes[start] = declaration;
                    frame.routine.blocks[i].nodes[start + 1] = region;
                }
                prior = written - 1;
            } else {
                if (written !== j) {
                    frame.routine.blocks[i].nodes[written] = id;
                }
                written += 1;
            }
        }
        if (advance !== null && advance === size) {
            frame.routine.blocks[i].advanceAt = written;
        }
        while (frame.routine.blocks[i].nodes.len() > written) {
            frame.routine.blocks[i].nodes.pop();
        }
    }
}
