import { bypassesCatch, dispatch, silentChain, soleInstall } from "../frame/events.js";
import { type Departure, EntryKey } from "@program/targets/control/events";
import { type uint32, type borrow, Error, is, type mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Action, EndRange, type Work, type Entry, Guarded, Install, StepRef } from "@program/targets/control/cleanup";
import type { Block } from "../../tree/block.js";
import { If, Finalized, Protect } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { applyChanges, nativeEnd, sampled, writeEnd } from "./ends.js";
import { protectedWork } from "./entries.js";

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
        } else if (!nativeEnd(frame, source, work)) {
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

function installOnBoth(frame: Frame, source: Source, step: Action, failure: Departure, owner: EntryKey): boolean {
    const successor = step.success;
    if (
        successor === null ||
        dispatch(frame, failure.arrival) !== null ||
        bypassesCatch(frame, failure) ||
        !soleInstall(source.cleanup, successor, owner)
    ) {
        return false;
    }
    const first = source.cleanup.first(failure.entry);
    if (!is<EntryKey>(first)) {
        return false;
    }
    const entry = rowAt(source.cleanup.entries, first.position);
    const start = entry.start;
    if (
        !is<StepRef>(start) ||
        rowCount(entry.sample) !== 0 ||
        rowCount(entry.changes) !== 0 ||
        entry.onFailure !== null ||
        !soleInstall(source.cleanup, start, owner)
    ) {
        return false;
    }
    const next = entry.success;
    return !is<EntryKey>(next) || silentChain(source.cleanup, next, frame.limits);
}
