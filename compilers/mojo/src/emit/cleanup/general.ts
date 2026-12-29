import { Installation, install } from "../statements/stores.js";
import { passThrough, onFailure } from "../statements/exits.js";
import type { Departure } from "@program/targets/control/events";
import {
    type Work,
    type InstallValue,
    type Step,
    Guarded,
    Install,
    type GeneralRef,
    StepRef,
} from "@program/targets/control/cleanup";
import type { Reading } from "../frame/source.js";
import { type List, rowAt, rowCount } from "@platform/list";
import { type borrow, is, Error, type mut } from "@platform/core";
import { Id } from "@base/identity/id";
import type { Expression } from "../../tree/expression.js";
import { If, Protect } from "../../tree/statement.js";
import { guard, applyChanges, writeEnd } from "./ends.js";
import type { Frame } from "../frame/frame.js";

export function writeGeneral(reading: Reading, frame: mut<Frame>, plan: GeneralRef): void {
    const steps: borrow<List<Step>> = rowAt(reading.cleanup.generals, plan.position).steps;
    if (rowCount(steps) !== 0) {
        writeStep(reading, frame, new StepRef(plan, 0), null);
    }
}

export function writeStep(reading: Reading, frame: mut<Frame>, at: StepRef, installation: Installation | null): void {
    const steps: borrow<List<Step>> = rowAt(reading.cleanup.generals, at.plan.position).steps;
    const step = rowAt(steps, at.position);
    if (is<Guarded>(step)) {
        const key = step.sample;
        const read = frame.samples.lookup(key.scope.position, key.position);
        const test = read === null ? guard(frame, key) : new Id<Expression>(read);
        const yes = step.yes;
        const no = step.no;
        frame.begin();
        if (yes !== null) {
            writeStep(reading, frame, yes, installation);
        }
        const passing = frame.end();
        frame.begin();
        if (no !== null) {
            writeStep(reading, frame, no, installation);
        }
        const failing = frame.end();
        frame.statement(new If(test, passing, failing));
        return;
    }
    applyChanges(frame, step.before);
    const failure: borrow<Departure | null> = step.failure;
    if (failure !== null && !passThrough(reading, frame, failure)) {
        frame.begin();
    }
    const work: borrow<Work> = step.work;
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
        if (empty && installation !== null) {
            remaining = new Installation(installation.place, installation.value, installation.pointer, true);
        }
    }
    if (failure !== null && !passThrough(reading, frame, failure)) {
        const body = frame.end();
        const handler = onFailure(reading, frame, failure, remaining);
        frame.statement(new Protect(body, handler, null));
    }
    const next = step.success;
    if (next !== null) {
        writeStep(reading, frame, next, remaining);
    }
}
