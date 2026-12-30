import { bypassesCatch, dispatch, silentChain, soleInstall } from "../frame/events.js";
import { type Departure, EntryKey, type Event } from "@program/targets/control/events";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { type Action, EndRange, Guarded, Install, StepRef, type Work } from "@program/targets/control/cleanup";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

import type { Block } from "../../tree/block.js";
import { Finalized, If, Protect } from "../../tree/statement.js";
import { applyChanges, nativeEnd, sampled, writeEnd } from "./ends.js";

export type ProtectWork = (
    frame: mut<Frame>,
    source: Source,
    body: Block,
    failure: Departure | Event,
    install: Block | null,
) => void;

export class GeneralRange implements ImplicitlyCopyable {
    readonly owner: EntryKey;
    readonly start: StepRef | null;
    readonly stop: StepRef | null;

    constructor(owner: EntryKey, start: StepRef | null, stop: StepRef | null) {
        this.owner = owner;
        this.start = start;
        this.stop = stop;
    }
}

export function installOnBoth(
    frame: Frame,
    source: Source,
    step: Action,
    failure: Departure,
    owner: EntryKey,
): boolean {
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

function sameStep(a: StepRef, b: StepRef | null): boolean {
    return (
        b !== null &&
        a.position === b.position &&
        a.plan.position === b.plan.position &&
        a.plan.owner.serial === b.plan.owner.serial
    );
}

function arm(
    frame: mut<Frame>,
    source: Source,
    range: GeneralRange,
    install: Block | null,
    protect: ProtectWork,
): Block {
    frame.enter();
    writeGeneral(frame, source, range, install, protect);
    const items = frame.leave();
    return frame.link.tree.block(items);
}

export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    range: GeneralRange,
    installation: Block | null,
    protect: ProtectWork,
): void {
    let next = range.start;
    while (next !== null && !sameStep(next, range.stop)) {
        if (next.plan.owner.serial !== source.cleanup.owner.serial) {
            throw new Error("Foreign cleanup plan");
        }
        const plan = rowAt(source.cleanup.generals, next.plan.position);
        const step = rowAt(plan.steps, next.position);
        if (is<Guarded>(step)) {
            const test = sampled(frame, step.sample);
            const yes = arm(frame, source, new GeneralRange(range.owner, step.yes, step.join), installation, protect);
            const other = step.no;
            const no =
                other === null || sameStep(other, step.join)
                    ? null
                    : arm(frame, source, new GeneralRange(range.owner, other, step.join), installation, protect);
            frame.statement(new If(test, yes, no));
            next = step.join;
            continue;
        }
        applyChanges(frame, step.before);
        const work: borrow<Work> = step.work;
        const failure: borrow<Departure | null> = step.failure;
        if (is<Install | EndRange>(work)) {
            if (installation === null) {
                throw new Error("Missing prepared replacement");
            }
            if (is<Install>(work) && work.entry.owner.serial !== range.owner.owner.serial) {
                throw new Error("Foreign installation");
            }
            if (is<EndRange>(work) && failure !== null) {
                protect(frame, source, installation, failure, null);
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
            if (
                range.stop === null &&
                installation !== null &&
                installOnBoth(frame, source, step, failure, range.owner)
            ) {
                frame.statement(new Protect(block, new Finalized(installation)));
                return;
            }
            protect(frame, source, block, failure, installation);
        }
        next = step.success;
    }
}
