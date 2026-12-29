import { signalCompleted, signalFailed } from "@program/targets/control/bodies";
import type { ImplicitlyCopyable } from "@platform/core";
import { selectNative } from "../statements/exits.js";
import { eventAt, emitGroup, handled } from "../frame/events.js";
import { type Event, type Outcome, Path, Outcomes } from "@program/targets/control/events";
import type { Point } from "@core/bodies/structure";
import { Syntax } from "../../tree/expression.js";
import { replace } from "lang:storage";
import { rowAt, rowCount, type List } from "@platform/list";
import { OrderedStart, Ordered, StepRef, Arrive } from "@program/targets/control/cleanup";
import { retained } from "../frame/bindings.js";
import { Type } from "../../tree/type.js";
import { Declare } from "../../tree/statement.js";
import { flag, applyChanges } from "./ends.js";
import { writeOrdered } from "./ordered.js";
import { writeGeneral } from "./general.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import { Departure, type EntryKey } from "@program/targets/control/events";
import type { Homes } from "../frame/bindings.js";

export function projectCleanup(body: SelectedBody, homes: Homes): Cleanup {
    return body.cleanup(retained(homes));
}

export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: uint32 | ContentCall | null,
): void {
    if (is<Departure>(start)) {
        selectNative(frame, start);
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
            const saved = frame.temporary(new Type("bool"), "wasLive");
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
            if (!frame.protectedScopes.contains(scope.position)) {
                writeOrdered(frame, source, entry, region.form);
            }
        } else if (is<StepRef>(work)) {
            writeGeneral(frame, source, work, installation);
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
            const home = frame.temporary(new Type("bool"), "live");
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

export function freshGuards(frame: mut<Frame>, source: Source): void {
    let code = replace(frame.routine.blocks[0].nodes, []);
    for (let slot: uint32 = 0; slot < frame.routine.variables.len(); slot += 1) {
        if (frame.routine.variables[slot].conditional) {
            frame.emit(new Declare(slot, null, false));
        }
    }
    for (let i: uint32 = 0; i < rowCount(source.cleanup.regions); i += 1) {
        const region = rowAt(source.cleanup.regions, i);
        if (region !== null && region.enter === null) {
            declareGuards(frame, region);
        }
    }
    for (const node of code) {
        frame.routine.blocks[0].nodes.push(node);
    }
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
        if (is<Path>(result)) {
            const block = frame.routine.child();
            frame.routine.enter(block);
            enterCleanup(frame, source, result.transfer, null);
            frame.routine.leave();
            emitGroup(frame, event, group, rowCount(groups), block);
        }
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

export class ContentCall implements ImplicitlyCopyable {
    readonly expression: uint32;
    constructor(expression: uint32) {
        this.expression = expression;
    }
}
