import type { Departure } from "@program/targets/control/events";
import type { Block } from "../../tree/block.js";
import { Installation, install } from "../statements/stores.js";
import { passThrough, onFailure, protectProved } from "../statements/exits.js";
import {
    type Action,
    type Work,
    type InstallValue,
    type Step,
    EndValue,
    Guarded,
    Install,
    StepRef,
} from "@program/targets/control/cleanup";
import type { Reading } from "../frame/source.js";
import { type List, rowAt } from "@platform/list";
import { type borrow, is, Error, type mut, type ImplicitlyCopyable, type uint32 } from "@platform/core";
import { If, Protect } from "../../tree/statement.js";
import { sampled, applyChanges, endRaises, writeEnd } from "./ends.js";
import type { Frame } from "../frame/frame.js";

export function writeStep(reading: Reading, frame: mut<Frame>, at: StepRef, installation: Installation | null): void {
    writeUntil(reading, frame, at, null, installation);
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
    return is<Installation>(yes) && is<Installation>(no) && yes.empty === no.empty;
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
    const proved =
        failure === null && !reading.body.signature.fails && !is<Install>(work) && endRaises(reading, frame, work);
    if (proved || (failure !== null && !passThrough(reading, frame, failure))) {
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
            remaining = new Installation(installation.place, installation.value, installation.pointer, empty);
        }
    }
    if (failure !== null && !passThrough(reading, frame, failure)) {
        const body = frame.end();
        const handler = onFailure(reading, frame, failure, remaining);
        frame.statement(new Protect(body, handler, null));
    }
    if (proved) {
        const body = frame.end();
        protectProved(frame, body);
    }
    return remaining;
}
