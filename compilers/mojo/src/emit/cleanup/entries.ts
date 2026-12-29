import {
    EnterCleanup,
    Ordered,
    OrderedStart,
    StepRef,
    type Cleanup,
    type Region,
} from "@program/targets/control/cleanup";
import type { Reading } from "../frame/source.js";
import { is, Error, type uint32, type mut } from "@platform/core";
import { rowAt, rowCount, type List } from "@platform/list";
import { truth } from "../frame/expression.js";
import { guard, applyChanges } from "./ends.js";
import { writeOrdered } from "./ordered.js";
import { writeStep } from "./general.js";
import type { Frame } from "../frame/frame.js";
import { type Departure, EntryKey } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { BindingRef } from "@core/bodies/structure";

export function projectCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    return body.cleanup(retained);
}

export function finishScope(frame: mut<Frame>, region: Region | null): void {
    if (region === null) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
        frame.flags.pop();
    }
}

export function enterCleanup(reading: Reading, frame: mut<Frame>, departure: Departure): void {
    applyChanges(frame, departure.changes);
    const failure = rowAt(reading.cleanup.entries, departure.entry.position).failure;
    entryBlock(reading, frame, is<EnterCleanup>(failure) ? failure.entry : departure.entry);
}

export function entryBlock(reading: Reading, frame: mut<Frame>, key: EntryKey): void {
    const item = rowAt(reading.cleanup.entries, key.position);
    if (item.key.owner.serial !== key.owner.serial) {
        throw new Error("Cleanup belongs to another activation");
    }

    for (let i: uint32 = 0; i < rowCount(item.sample); i += 1) {
        const sample = rowAt(item.sample, i);
        const original = guard(frame, sample);
        const snapshot = frame.temporary(original, false);
        frame.samples.insert(sample.scope.position, sample.position, snapshot.position);
    }
    applyChanges(frame, item.changes);
    const work = item.start;
    if (is<OrderedStart>(work)) {
        const scope = item.scope;
        if (scope === null) {
            throw new Error("Ordered cleanup without scope");
        }
        const region = rowAt(reading.cleanup.regions, scope.position);
        if (region === null || !is<Ordered>(region.form)) {
            throw new Error("Missing ordered cleanup region");
        }
        writeOrdered(reading, frame, item, region.form, work);
    } else if (is<StepRef>(work)) {
        writeStep(reading, frame, work);
    }
    for (let i: uint32 = 0; i < rowCount(item.sample); i += 1) {
        frame.samples.pop();
    }
    const next = item.success;
    if (is<EntryKey>(next)) {
        entryBlock(reading, frame, next);
    }
}

export function enterScope(frame: mut<Frame>, region: Region | null): void {
    if (region === null) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
        const initial = rowAt(region.initial, i);
        const value = truth(frame.link.tree, initial.value);
        const flag = frame.temporary(value, false);
        frame.flags.insert(initial.guard.scope.position, initial.guard.position, flag.position);
    }
}
