import { concat, decimal } from "../../platform/format.js";
import { Assign } from "../../tree/statement.js";
import { receiver } from "../../tree/expression.js";
import { member, truth } from "../frame/expression.js";
import { Snapshot, type Frame } from "../frame/frame.js";
import { appendRow, popRow, rowAt, rowCount, type List } from "@platform/list";
import type { Installation } from "../statements/stores.js";
import { EnterCleanup, OrderedStart, StepRef, type Cleanup, type Region } from "@program/targets/control/cleanup";
import type { Reading } from "../frame/source.js";
import { is, Error, type uint32, type mut } from "@platform/core";
import { guard, applyChanges } from "./ends.js";
import { writeOrdered } from "./ordered.js";
import { writeStep } from "./general.js";
import { type Departure, EntryKey } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { BindingRef } from "@core/bodies/structure";

export function projectCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    return body.cleanup(retained);
}

export function flagField(scope: uint32, position: uint32): string {
    return concat(concat(concat("flag_", decimal(scope)), "_"), decimal(position));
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
): void {
    const failure = rowAt(reading.cleanup.entries, departure.entry.position).failure;
    entryBlock(reading, frame, is<EnterCleanup>(failure) ? failure.entry : departure.entry, installation);
}

export function entryBlock(
    reading: Reading,
    frame: mut<Frame>,
    key: EntryKey,
    installation: Installation | null,
): void {
    const item = rowAt(reading.cleanup.entries, key.position);
    if (item.key.owner.serial !== key.owner.serial) {
        throw new Error("Cleanup belongs to another activation");
    }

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
    const next = item.success;
    if (is<EntryKey>(next)) {
        entryBlock(reading, frame, next, installation);
    }
}

export function enterScope(frame: mut<Frame>, region: Region | null): void {
    if (region === null) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
        const initial = rowAt(region.initial, i);
        const value = truth(frame.link.tree, initial.value);
        const flag = guard(frame, initial.guard);
        frame.statement(new Assign(flag, value));
    }
}
